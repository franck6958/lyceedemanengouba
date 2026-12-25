"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { requireActionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { refreshAbsenceAlerts } from "@/lib/student-alerts";
import {
  findRollCallClass,
  getRollCallSubjects,
  schoolTime,
  schoolToday,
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
  sanctionSchema,
  type AbsenceEntryValues,
  type AbsencesBatchValues,
  type SanctionValues,
} from "@/lib/validation/discipline";

type Change = {
  entry: AbsenceEntryValues;
  wasAbsent: boolean;
  wasLate: boolean;
};

export async function saveAbsences(values: AbsencesBatchValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );
  const parsed = absencesBatchSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { class_id: classId, date: dateText } = parsed.data;
  // Nobody is both absent and late.
  const entries = parsed.data.entries.map((e) => ({
    ...e,
    late: e.late && !e.absent,
  }));
  const date = new Date(dateText);

  const klass = await findRollCallClass(profile, classId);
  if (!klass) return { error: "notAssigned" as const };

  const [{ subjects, proposedId }, enrollments, staff] = await Promise.all([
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
  ]);
  const subject =
    subjects.find((s) => s.id === (parsed.data.subject_id ?? proposedId)) ?? null;
  // Parents are told the subject: with several, it must not be guessed.
  if (!subject && subjects.length > 0) return { error: "subject" as const };
  const students = new Map(enrollments.map((e) => [e.student.id, e.student]));
  if (
    entries.some((e) => !students.has(e.student_id)) ||
    new Set(entries.map((e) => e.student_id)).size !== entries.length
  ) {
    return { error: "studentsChanged" as const };
  }

  const isToday = dateText === schoolToday();
  const takenAt = new Date();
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
        subject,
      },
      takenOn: schoolToday(),
      takenAt: schoolTime(takenAt),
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
  const reachedGuardians = new Set<string>();
  try {
    await prisma.$transaction(
      async (tx) => {
        // Serialise saves of the same class, so that two people saving at once
        // cannot both see the old state and notify parents twice.
        await tx.$queryRaw`SELECT "id" FROM "Class" WHERE "id" = ${classId} FOR UPDATE`;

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

        const sentAt = new Date();
        await tx.notification.createMany({
          data: toNotify.flatMap((change) =>
            students
              .get(change.entry.student_id)!
              .guardians.map(({ guardianId, guardian }) => {
                if (guardian.userLink) reachedGuardians.add(guardianId);
                const { subject, body } = content(
                  change,
                  guardian.userLink?.preferredLocale === "en" ? "en" : "fr"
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
      },
      { timeout: 15_000 }
    );
  } catch (error) {
    console.error("save_absences_failed", error);
    return { error: "unknown" as const };
  }

  await logAudit(profile, "update", "absences", classId, { date: dateText });

  after(() => refreshAbsenceAlerts(classId));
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

export async function createSanction(values: SanctionValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur"
  );
  const parsed = sanctionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let sanctionId: string;
  try {
    const sanction = await prisma.sanction.create({
      data: {
        studentId: parsed.data.student_id,
        type: parsed.data.type,
        reason: parsed.data.reason,
        date: new Date(parsed.data.date),
        decidedById: profile.staffId,
      },
    });
    sanctionId = sanction.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "sanction", sanctionId);
  revalidatePath("/", "layout");
  return { success: true as const };
}
