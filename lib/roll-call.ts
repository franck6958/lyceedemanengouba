import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { IN_CLASS } from "@/lib/next-year";
import type { Prisma, UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { SessionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { shouldTellParents, summarizeDay } from "@/lib/day-attendance";
import { refreshAbsenceAlerts } from "@/lib/student-alerts";
import { deliver } from "@/lib/teacher-attendance/outbox";
import { reportFromRollCall } from "@/lib/teacher-attendance/service";
import {
  findRollCallClass,
  getDayLessons,
  getRollCallSubjects,
  schoolTime,
  schoolToday,
  type DayLesson,
} from "@/lib/attendance";
import {
  notifyStudentGuardians,
  absenceTemplate,
  latenessTemplate,
  presenceTemplate,
  type NotificationLocale,
} from "@/lib/notifications";
import {
  absencesBatchSchema,
  type AbsenceEntryValues,
  type AbsencesBatchValues,
} from "@/lib/validation/discipline";
import { toLocale } from "@/i18n/routing";

type Change = {
  entry: AbsenceEntryValues;
  wasAbsent: boolean;
  wasLate: boolean;
};

/**
 * Saves the roll call of one lesson, then works out the day again from all of
 * them. Returns what the parents are to be told.
 */
async function saveLessonRollCall(
  tx: Prisma.TransactionClient,
  {
    lesson,
    classId,
    date,
    entries,
    isToday,
    teacherAbsent,
    taker,
  }: {
    lesson: DayLesson;
    classId: string;
    date: Date;
    entries: (AbsenceEntryValues & { late: boolean })[];
    isToday: boolean;
    teacherAbsent: boolean;
    taker: { id: string | null; role: UserRole; at: Date };
  }
): Promise<Change[]> {
  const { startTime } = lesson;
  // Read again: the class is locked now, so nobody else is saving.
  const calls = await tx.lessonRollCall.findMany({
    where: { classId, date },
    include: { entries: true },
    orderBy: { startTime: "asc" },
  });
  const own = calls.find((c) => c.startTime === startTime);
  const others = calls.filter((c) => c.startTime !== startTime);
  const before = others.findLast((c) => c.startTime < startTime);
  const find = (call: (typeof calls)[number] | undefined, studentId: string) =>
    call?.entries.find((e) => e.studentId === studentId) ?? null;

  const rows = entries.map((e) => ({
    studentId: e.student_id,
    present: !e.absent,
    late: e.late,
    justified: e.absent && e.justified,
    justification: (e.absent && e.justification) || null,
  }));
  const unchanged =
    own &&
    own.teacherAbsent === teacherAbsent &&
    own.entries.length === rows.length &&
    rows.every((r) => {
      const was = find(own, r.studentId);
      return (
        was &&
        was.present === r.present &&
        was.late === r.late &&
        was.justified === r.justified &&
        was.justification === r.justification
      );
    });
  if (unchanged) return [];

  if (own) await tx.lessonRollCall.delete({ where: { id: own.id } });
  await tx.lessonRollCall.create({
    data: {
      classId,
      date,
      startTime,
      endTime: lesson.endTime,
      subjectId: lesson.subject?.id ?? null,
      teacherId: lesson.teacher?.id ?? null,
      teacherAbsent,
      takenById: taker.id,
      takenByRole: taker.role,
      takenAt: taker.at,
      entries: { createMany: { data: rows } },
    },
  });

  const days = rows.map((row) => ({
    studentId: row.studentId,
    ...summarizeDay([
      { startTime, ...row },
      ...others.flatMap((call) => {
        const entry = find(call, row.studentId);
        return entry ? [{ ...entry, startTime: call.startTime }] : [];
      }),
    ]),
  }));
  const scope = { date, studentId: { in: rows.map((r) => r.studentId) } };
  await tx.absence.deleteMany({ where: scope });
  await tx.attendanceRecord.deleteMany({ where: scope });
  await tx.absence.createMany({
    data: days
      .filter((d) => !d.present)
      .map(({ studentId, justified, justification }) => ({
        studentId,
        classId,
        date,
        justified,
        justification,
        recordedById: taker.id,
      })),
  });
  await tx.attendanceRecord.createMany({
    data: days.map(({ studentId, present, late }) => ({
      studentId,
      classId,
      date,
      present,
      late,
      recordedById: taker.id,
      recordedByRole: taker.role,
      subjectId: taker.role === "enseignant" ? lesson.subject?.id : null,
      recordedAt: taker.at,
    })),
  });

  return entries.flatMap((entry, i) => {
    const saved = find(own, entry.student_id);
    const tell = shouldTellParents(rows[i], {
      saved,
      before: find(before, entry.student_id),
      isToday,
    });
    // "Corrects" is only said of this same lesson.
    return tell
      ? [
          {
            entry,
            wasAbsent: saved?.present === false,
            wasLate: saved?.late ?? false,
          },
        ]
      : [];
  });
}

/**
 * Saves a roll call and tells the parents. `kept` when a teacher's device sends
 * it, maybe hours later: the list of pupils or the timetable may have changed
 * since, and someone may have taken the roll call again.
 */
export async function saveRollCall(
  profile: SessionProfile,
  values: AbsencesBatchValues,
  kept?: { takenAt: Date }
) {
  const parsed = absencesBatchSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { class_id: classId, date: dateText } = parsed.data;
  // Nobody is both absent and late.
  let entries = parsed.data.entries.map((e) => ({
    ...e,
    late: e.late && !e.absent,
  }));
  const date = new Date(dateText);

  const klass = await findRollCallClass(profile, classId);
  if (!klass) return { error: "notAssigned" as const };

  const [{ subjects, proposedId }, enrollments, staff, day] = await Promise.all([
    getRollCallSubjects(profile, classId, dateText),
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      select: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            guardians: {
              select: {
                guardianId: true,
                guardian: {
                  select: { userLink: { select: { preferredLocale: true } } },
                },
              },
            },
          },
        },
      },
    }),
    profile.staffId
      ? prisma.staff.findUnique({
          where: { id: profile.staffId },
          select: { firstName: true, lastName: true, position: true },
        })
      : null,
    getDayLessons(classId, dateText),
  ]);
  // Someone has called the whole day meanwhile: it goes with it.
  const at = kept && day.wholeDay ? undefined : parsed.data.at;
  const lesson = at
    ? (day.lessons.find((l) => l.startTime === at) ??
      (kept && day.lessons.find((l) => l.startTime <= at && at < l.endTime)))
    : undefined;
  // The timetable, or the way the day is called, has changed meanwhile.
  if (at ? !lesson : !day.wholeDay) return { error: "lessonChanged" as const };
  const subject =
    subjects.find((s) => s.id === (parsed.data.subject_id ?? proposedId)) ?? null;
  // Parents are told the subject: with several, it must not be guessed.
  if (!lesson && !subject && subjects.length > 0) return { error: "subject" as const };
  const students = new Map(enrollments.map((e) => [e.student.id, e.student]));
  if (kept) entries = entries.filter((e) => students.has(e.student_id));
  if (
    (kept && entries.length === 0) ||
    entries.some((e) => !students.has(e.student_id)) ||
    new Set(entries.map((e) => e.student_id)).size !== entries.length
  ) {
    return { error: "studentsChanged" as const };
  }

  const isToday = dateText === schoolToday();
  const takenAt = kept?.takenAt ?? new Date();
  const content = (change: Change, locale: NotificationLocale) => {
    const student = students.get(change.entry.student_id)!;
    const context = {
      studentName: `${student.lastName} ${student.firstName}`,
      className: klass.name,
      date: dateText,
      takenBy: {
        name: staff && `${staff.lastName} ${staff.firstName}`,
        role: profile.role,
        position: staff?.position ?? null,
        subject: lesson ? null : subject,
      },
      takenOn: schoolToday(),
      takenAt: schoolTime(takenAt),
      lesson: lesson && {
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        subject: lesson.subject,
      },
    };
    return change.entry.absent
      ? absenceTemplate(locale, {
          ...context,
          justified: change.entry.justified,
        })
      : change.entry.late
        ? latenessTemplate(locale, { ...context, corrected: change.wasAbsent })
        : presenceTemplate(locale, {
            ...context,
            corrected: change.wasAbsent
              ? "absence"
              : change.wasLate
                ? "lateness"
                : null,
          });
  };

  let toNotify: Change[] = [];
  let newer = false;
  const reachedGuardians = new Set<string>();
  try {
    await prisma.$transaction(
      async (tx) => {
        // Serialise saves of the same class, so that two people saving at once
        // cannot both see the old state and notify parents twice.
        await tx.$queryRaw`SELECT "id" FROM "Class" WHERE "id" = ${classId} FOR UPDATE`;

        // Taken again since, by the discipline office or from another device.
        if (kept) {
          // Sent twice, the same one may seem a little later than itself.
          const since = { gt: new Date(takenAt.getTime() + 60_000) };
          const later = lesson
            ? await tx.lessonRollCall.count({
                where: {
                  classId,
                  date,
                  startTime: lesson.startTime,
                  takenAt: since,
                },
              })
            : await tx.attendanceRecord.count({
                where: { classId, date, recordedAt: since },
              });
          if (later > 0) {
            newer = true;
            return;
          }
        }

        if (lesson) {
          toNotify = await saveLessonRollCall(tx, {
            lesson,
            classId,
            date,
            entries,
            isToday,
            teacherAbsent:
              parsed.data.teacher_absent &&
              lesson.teacher?.id !== profile.staffId,
            taker: { id: profile.staffId, role: profile.role, at: takenAt },
          });
          await createNotifications(tx);
          return;
        }

        const scope = {
          date,
          studentId: { in: entries.map((e) => e.student_id) },
        };
        const [records, absences] = await Promise.all([
          tx.attendanceRecord.findMany({ where: scope }),
          tx.absence.findMany({ where: scope }),
        ]);
        const recordOf = new Map(records.map((r) => [r.studentId, r]));
        const absenceOf = new Map(absences.map((a) => [a.studentId, a]));

        const changed = entries.filter((e) => {
          const absence = absenceOf.get(e.student_id);
          return (
            recordOf.get(e.student_id)?.present !== !e.absent ||
            recordOf.get(e.student_id)?.late !== e.late ||
            !!absence !== e.absent ||
            (absence &&
              (absence.justified !== e.justified ||
                absence.justification !== (e.justification || null)))
          );
        });
        if (changed.length === 0) return;

        const changedScope = {
          date,
          studentId: { in: changed.map((e) => e.student_id) },
        };
        await tx.absence.deleteMany({ where: changedScope });
        await tx.attendanceRecord.deleteMany({ where: changedScope });
        await tx.absence.createMany({
          data: changed
            .filter((e) => e.absent)
            .map((e) => ({
              studentId: e.student_id,
              classId,
              date,
              justified: e.justified,
              justification: e.justification || null,
              recordedById: profile.staffId,
            })),
        });
        await tx.attendanceRecord.createMany({
          data: changed.map((e) => ({
            studentId: e.student_id,
            classId,
            date,
            present: !e.absent,
            late: e.late,
            recordedById: profile.staffId,
            recordedByRole: profile.role,
            subjectId: subject?.id ?? null,
            recordedAt: takenAt,
          })),
        });

        // Parents hear about a new absence, a change of its justification, a
        // corrected absence, a lateness, and today's presences — not about presences
        // entered later for a past day, nor about an unchanged roll call.
        toNotify = changed
          .map((entry) => ({
            entry,
            wasAbsent: absenceOf.has(entry.student_id),
            wasLate: recordOf.get(entry.student_id)?.late ?? false,
          }))
          .filter(({ entry, wasAbsent, wasLate }) =>
            entry.absent
              ? !wasAbsent ||
                absenceOf.get(entry.student_id)!.justified !== entry.justified
              : wasAbsent || wasLate || entry.late || isToday
          );

        await createNotifications(tx);
      },
      { timeout: 15_000 }
    );

    /** What the parents read in the application. */
    async function createNotifications(tx: Prisma.TransactionClient) {
        const sentAt = new Date();
        await tx.notification.createMany({
          data: toNotify.flatMap((change) =>
            students
              .get(change.entry.student_id)!
              .guardians.map(({ guardianId, guardian }) => {
                if (guardian.userLink) reachedGuardians.add(guardianId);
                const { subject, body } = content(
                  change,
                  toLocale(guardian.userLink?.preferredLocale)
                );
                return {
                  establishmentId: profile.establishmentId,
                  event: change.entry.absent
                    ? ("absence_recorded" as const)
                    : ("presence_recorded" as const),
                  channel: "app" as const,
                  guardianId,
                  studentId: change.entry.student_id,
                  subject,
                  body,
                  status: "sent" as const,
                  sentAt,
                };
              })
          ),
        });
    }
  } catch (error) {
    console.error("save_absences_failed", error);
    return { error: "unknown" as const };
  }

  if (newer) return { error: "newer" as const };

  await logAudit(profile, "update", "absences", classId, {
    date: dateText,
    ...(at ? { lesson: at } : {}),
  });

  after(() => refreshAbsenceAlerts(classId));
  if (lesson?.teacher && parsed.data.teacher_absent) {
    const ref = {
      staffId: lesson.teacher.id,
      classId,
      date: dateText,
      startTime: lesson.startTime,
    };
    after(async () => {
      try {
        await deliver(await reportFromRollCall(profile, ref));
      } catch (error) {
        console.error("teacher_absence_report_failed", error);
      }
    });
  }
  // Push, e-mail and SMS go out once the teacher has their answer. A plain
  // "present" only uses push: one e-mail or SMS per pupil per day would be
  // costly and would exhaust the quotas absences depend on.
  after(() =>
    Promise.all(
      toNotify.map((change) =>
        notifyStudentGuardians(
          profile.establishmentId,
          change.entry.student_id,
          change.entry.absent ? "absence_recorded" : "presence_recorded",
          (locale) => content(change, locale),
          {
            pushOnly: !change.entry.absent && !change.wasAbsent,
            inBell: true,
          }
        )
      )
    )
  );

  revalidatePath("/", "layout");
  return { success: true as const, notifiedParents: reachedGuardians.size };
}
