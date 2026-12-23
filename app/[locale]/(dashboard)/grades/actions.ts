"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireActionProfile,
  ADMIN_ROLES,
  COUNCIL_ROLES,
  ForbiddenError,
} from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { notifyStudentGuardians, resultsTemplate } from "@/lib/notifications";
import { computeStudentTermReport } from "@/lib/grades";
import {
  termSchema,
  sequenceSchema,
  gradesBatchSchema,
  remarkSchema,
  type TermValues,
  type SequenceValues,
  type GradesBatchValues,
  type RemarkValues,
} from "@/lib/validation/grades";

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
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "term", termId);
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
    return { error: error instanceof Error ? error.message : "unknown" };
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

  try {
    await prisma.$transaction(
      parsed.data.grades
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
        )
    );
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "update", "grades", parsed.data.class_id, {
    subject_id: parsed.data.subject_id,
    sequence_id: parsed.data.sequence_id,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function saveRemark(values: RemarkValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "enseignant"
  );
  const parsed = remarkSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { student_id: studentId, term_id: termId, remark, details } = parsed.data;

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

  const [student, term, previous] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, establishmentId: profile.establishmentId },
      select: { firstName: true, lastName: true, establishmentId: true },
    }),
    prisma.term.findFirst({
      where: {
        id: termId,
        schoolYear: { establishmentId: profile.establishmentId },
      },
      select: { name: true, schoolYearId: true },
    }),
    prisma.reportCardRemark.findUnique({
      where: { studentId_termId: { studentId, termId } },
      select: { remark: true },
    }),
  ]);
  if (!student || !term) return { error: "not_found" as const };

  try {
    const data = { remark, authorId: profile.staffId, ...details };
    await prisma.reportCardRemark.upsert({
      where: { studentId_termId: { studentId, termId } },
      create: { studentId, termId, ...data },
      update: data,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(
    profile,
    "update",
    "report_card_remark",
    studentId,
    { term_id: termId }
  );

  // Tell guardians once, when the council's remark is first written: later
  // corrections must not send them the same message again.
  const enrollment =
    remark && !previous?.remark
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
  return { success: true as const };
}
