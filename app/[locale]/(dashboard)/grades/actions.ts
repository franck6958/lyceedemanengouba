"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { actionFailed } from "@/lib/action-error";
import { prisma } from "@/lib/prisma";
import { visibleStudents } from "@/lib/student-access";
import {
  requireActionProfile,
  ADMIN_ROLES,
  COUNCIL_ROLES,
  ForbiddenError,
} from "@/lib/auth/session";
import { contradictions } from "@/lib/council-remark";
import { logAudit } from "@/lib/audit";
import {
  absenceHoursTemplate,
  notifyStudentGuardians,
  resultsTemplate,
  type NotificationLocale,
} from "@/lib/notifications";
import { computeStudentTermReport } from "@/lib/grades";
import { refreshHonourCertificates } from "@/lib/honour-certificates";
import { refreshGradeAlerts } from "@/lib/student-alerts";
import {
  termSchema,
  termStartSchema,
  sequenceSchema,
  gradesBatchSchema,
  remarkSchema,
  type TermValues,
  type TermStartValues,
  type SequenceValues,
  type GradesBatchValues,
  type RemarkValues,
} from "@/lib/validation/grades";
import { toLocale } from "@/i18n/routing";

/** The place of a term in its year, or of a sequence in its term, is taken once. */
const failure = (error: unknown) =>
  (error as { code?: string }).code === "P2002"
    ? ("duplicate" as const)
    : ("failed" as const);

export async function createTerm(values: TermValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = termSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let termId: string;
  try {
    const term = await prisma.term.create({
      data: {
        schoolYearId: parsed.data.school_year_id,
        sectionId: parsed.data.section_id,
        name: parsed.data.name,
        order: parsed.data.order,
      },
    });
    termId = term.id;
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "create", "term", termId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** The first day of a term, on which the totals per term are based. */
export async function setTermStart(values: TermStartValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = termStartSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { term_id: termId, starts_on: day } = parsed.data;

  const term = await prisma.term.findFirst({
    where: {
      id: termId,
      schoolYear: { establishmentId: profile.establishmentId },
    },
    include: {
      schoolYear: {
        select: {
          startDate: true,
          endDate: true,
          terms: { select: { sectionId: true, order: true, startsOn: true } },
        },
      },
    },
  });
  if (!term) return { error: "invalid" as const };
  const startsOn = day ? new Date(day) : null;
  if (startsOn) {
    const { startDate, endDate, terms } = term.schoolYear;
    if (startsOn < startDate || startsOn > endDate) {
      return { error: "outsideYear" as const };
    }
    const inOrder = terms.every(
      (other) =>
        other.sectionId !== term.sectionId ||
        !other.startsOn ||
        other.order === term.order ||
        (other.order < term.order
          ? other.startsOn < startsOn
          : other.startsOn > startsOn)
    );
    if (!inOrder) return { error: "order" as const };
  }
  await prisma.term.update({ where: { id: termId }, data: { startsOn } });
  await logAudit(profile, "update", "term", termId, { starts_on: day });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function createSequence(values: SequenceValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = sequenceSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let sequenceId: string;
  try {
    const sequence = await prisma.sequence.create({
      data: {
        termId: parsed.data.term_id,
        name: parsed.data.name,
        order: parsed.data.order,
      },
    });
    sequenceId = sequence.id;
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "create", "sequence", sequenceId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function saveGrades(values: GradesBatchValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "enseignant"
  );
  const parsed = gradesBatchSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  if (profile.role === "enseignant") {
    const assignment = await prisma.staffAssignment.findFirst({
      where: {
        staffId: profile.staffId ?? "",
        classId: parsed.data.class_id,
        subjectId: parsed.data.subject_id,
      },
    });
    if (!assignment) {
      throw new ForbiddenError(
        "Vous n'êtes pas affecté à cette classe/matière."
      );
    }
  }

  // The class, the sequence and the pupils go together: a grade is found by its
  // pupil, and would otherwise be changed in a class that is someone else's.
  const studentIds = [...new Set(parsed.data.grades.map((g) => g.student_id))];
  const klass = await prisma.class.findFirst({
    where: {
      id: parsed.data.class_id,
      establishmentId: profile.establishmentId,
    },
    select: { schoolYearId: true, sectionId: true },
  });
  if (!klass) return { error: "invalid" as const };
  const [sequences, enrolled] = await Promise.all([
    prisma.sequence.count({
      where: { id: parsed.data.sequence_id, term: klass },
    }),
    prisma.enrollment.count({
      where: {
        classId: parsed.data.class_id,
        studentId: { in: studentIds },
      },
    }),
  ]);
  if (sequences === 0 || enrolled !== studentIds.length) {
    return { error: "invalid" as const };
  }

  try {
    // A grade sent empty was cleared: it no longer counts in the averages.
    const cleared = parsed.data.grades
      .filter((g) => g.score === null)
      .map((g) => g.student_id);
    await prisma.$transaction([
      prisma.grade.deleteMany({
        where: {
          studentId: { in: cleared },
          classId: parsed.data.class_id,
          subjectId: parsed.data.subject_id,
          sequenceId: parsed.data.sequence_id,
        },
      }),
      ...parsed.data.grades
        .filter((g) => g.score !== null)
        .map((g) =>
          prisma.grade.upsert({
            where: {
              studentId_subjectId_sequenceId: {
                studentId: g.student_id,
                subjectId: parsed.data.subject_id,
                sequenceId: parsed.data.sequence_id,
              },
            },
            create: {
              studentId: g.student_id,
              subjectId: parsed.data.subject_id,
              classId: parsed.data.class_id,
              sequenceId: parsed.data.sequence_id,
              score: g.score!,
              enteredById: profile.staffId,
            },
            update: {
              score: g.score!,
              enteredById: profile.staffId,
            },
          })
        ),
    ]);
  } catch (error) {
    return actionFailed(error);
  }

  await logAudit(profile, "update", "grades", parsed.data.class_id, {
    subject_id: parsed.data.subject_id,
    sequence_id: parsed.data.sequence_id,
  });
  after(() =>
    refreshGradeAlerts(parsed.data.class_id, parsed.data.sequence_id)
  );
  after(() =>
    refreshHonourCertificates(parsed.data.class_id, parsed.data.sequence_id)
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Hours as stored: two decimals. */
const storedHours = (value: unknown) =>
  value == null ? null : Math.round(Number(value) * 100) / 100;

export async function saveRemark(values: RemarkValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "enseignant"
  );
  const parsed = remarkSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const {
    student_id: studentId,
    term_id: termId,
    remark,
    details,
    notify_results: notifyResults = true,
  } = parsed.data;

  if (details && !COUNCIL_ROLES.includes(profile.role)) {
    return { error: "forbidden" as const };
  }
  if (!details && !remark) return { error: "invalid" as const };
  if (
    details?.unjustifiedHours != null &&
    details.absenceHours != null &&
    details.unjustifiedHours > details.absenceHours
  ) {
    return { error: "unjustified_exceeds_total" as const };
  }
  if (
    details &&
    contradictions({
      workBlame: !!details.workBlame,
      conductWarning: !!details.conductWarning,
      conductBlame: !!details.conductBlame,
      honourRoll: !!details.honourRoll,
      encouragements: !!details.encouragements,
      congratulations: !!details.congratulations,
    }).length > 0
  ) {
    return { error: "contradictory_decisions" as const };
  }

  const [student, term, previous] = await Promise.all([
    prisma.student.findFirst({
      where: { ...visibleStudents(profile), id: studentId },
      select: {
        firstName: true,
        lastName: true,
        establishmentId: true,
        guardians: {
          select: {
            guardianId: true,
            guardian: {
              select: { userLink: { select: { preferredLocale: true } } },
            },
          },
        },
      },
    }),
    prisma.term.findFirst({
      where: {
        id: termId,
        schoolYear: { establishmentId: profile.establishmentId },
      },
      select: { name: true, schoolYearId: true, sectionId: true, order: true },
    }),
    prisma.reportCardRemark.findUnique({
      where: { studentId_termId: { studentId, termId } },
      select: { remark: true, absenceHours: true, unjustifiedHours: true },
    }),
  ]);
  if (!student || !term) return { error: "not_found" as const };

  // The year is only decided on the report card of its last term.
  if (details?.decision) {
    const later = await prisma.term.count({
      where: {
        schoolYearId: term.schoolYearId,
        sectionId: term.sectionId,
        order: { gt: term.order },
      },
    });
    if (later > 0) return { error: "not_last_term" as const };
  }

  // Parents hear about hours that were added or changed. A first entry of 0 h
  // is not news, and saving the form again unchanged sends nothing.
  const before = {
    total: storedHours(previous?.absenceHours),
    unjustified: storedHours(previous?.unjustifiedHours),
  };
  const hours = details && {
    total: storedHours(details.absenceHours),
    unjustified: storedHours(details.unjustifiedHours),
  };
  const hadHours = !!before.total || !!before.unjustified;
  const hoursChanged =
    !!hours &&
    (hours.total !== before.total ||
      hours.unjustified !== before.unjustified) &&
    (hadHours || !!hours.total || !!hours.unjustified);
  const hoursContent = (locale: NotificationLocale) =>
    absenceHoursTemplate(locale, {
      studentName: `${student.lastName} ${student.firstName}`,
      termName: term.name,
      total: hours?.total ?? null,
      unjustified: hours?.unjustified ?? null,
      corrected: hadHours,
    });

  try {
    const data = { remark, authorId: profile.staffId, ...details };
    const sentAt = new Date();
    await prisma.$transaction([
      prisma.reportCardRemark.upsert({
        where: { studentId_termId: { studentId, termId } },
        create: { studentId, termId, ...data },
        update: data,
      }),
      prisma.notification.createMany({
        data: hoursChanged
          ? student.guardians.map(({ guardianId, guardian }) => ({
              establishmentId: student.establishmentId,
              event: "absence_recorded" as const,
              channel: "app" as const,
              guardianId,
              studentId,
              ...hoursContent(
                toLocale(guardian.userLink?.preferredLocale)
              ),
              status: "sent" as const,
              sentAt,
            }))
          : [],
      }),
    ]);
  } catch (error) {
    return actionFailed(error);
  }

  await logAudit(
    profile,
    "update",
    "report_card_remark",
    studentId,
    { term_id: termId }
  );

  if (hoursChanged) {
    after(() =>
      notifyStudentGuardians(
        student.establishmentId,
        studentId,
        "absence_recorded",
        hoursContent,
        { inBell: true }
      )
    );
  }

  // Tell guardians once, when the council's remark is first written: later
  // corrections must not send them the same message again.
  const enrollment =
    notifyResults && remark && !previous?.remark
      ? await prisma.enrollment.findUnique({
          where: {
            studentId_schoolYearId: {
              studentId,
              schoolYearId: term.schoolYearId,
            },
          },
          select: { classId: true },
        })
      : null;
  if (enrollment) {
    const report = await computeStudentTermReport(
      studentId,
      enrollment.classId,
      termId
    );
    await notifyStudentGuardians(
      student.establishmentId,
      studentId,
      "results_published",
      (locale) =>
        resultsTemplate(locale, {
          studentName: `${student.lastName} ${student.firstName}`,
          termName: term.name,
          average: report.average,
          rank: report.rank,
          classSize: report.classSize,
        })
    );
  }

  revalidatePath("/", "layout");
  return {
    success: true as const,
    // null: the hours did not change, so nobody had to be told.
    notifiedParents: hoursChanged
      ? student.guardians.filter((g) => g.guardian.userLink).length
      : null,
  };
}
