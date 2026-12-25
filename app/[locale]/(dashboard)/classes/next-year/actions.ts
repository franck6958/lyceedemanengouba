"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ADMIN_ROLES,
  REGISTRAR_ROLES,
  requireActionProfile,
} from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { findYearPair, IN_CLASS, nextYearLabel } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";

const oneYearLater = (date: Date) => {
  const later = new Date(date);
  later.setUTCFullYear(later.getUTCFullYear() + 1);
  return later;
};

/** Creates the year after the current one, a year later to the day. */
export async function createNextYear() {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const { establishmentId } = profile;
  const pair = await findYearPair(establishmentId);
  if (!pair) return { error: "failed" as const };
  if (pair.to) return { success: true as const };

  const { label, startDate, endDate } = pair.from;
  let year: { id: string };
  try {
    year = await prisma.schoolYear.create({
      data: {
        establishmentId,
        label: nextYearLabel(label, startDate, endDate),
        startDate: oneYearLater(startDate),
        endDate: oneYearLater(endDate),
      },
    });
  } catch {
    return { error: "failed" as const };
  }
  await logAudit(profile, "create", "school_year", year.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/**
 * Gives the next year the classes, subjects, teachers and terms of this one.
 * What is already there is left alone, so it can be run again.
 */
export async function copyClasses(fromYearId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const { establishmentId } = profile;
  const pair = await findYearPair(establishmentId, fromYearId);
  if (!pair?.to || pair.from.id !== fromYearId) {
    return { error: "not_found" as const };
  }
  const toYearId = pair.to.id;

  const [classes, existing, terms, existingTerms] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: fromYearId },
      include: { classSubjects: true, staffAssignments: true },
    }),
    prisma.class.findMany({
      where: { schoolYearId: toYearId },
      select: { sectionId: true, name: true },
    }),
    prisma.term.findMany({
      where: { schoolYearId: fromYearId },
      include: { sequences: true },
    }),
    prisma.term.findMany({
      where: { schoolYearId: toYearId },
      select: { sectionId: true },
    }),
  ]);
  const missing = classes.filter(
    (c) =>
      !existing.some((e) => e.sectionId === c.sectionId && e.name === c.name)
  );
  // A section whose terms were already set up keeps them.
  const missingTerms = terms.filter(
    (t) => !existingTerms.some((e) => e.sectionId === t.sectionId)
  );

  try {
    await prisma.$transaction([
      ...missing.map((c) =>
        prisma.class.create({
          data: {
            establishmentId,
            sectionId: c.sectionId,
            schoolYearId: toYearId,
            name: c.name,
            level: c.level,
            capacity: c.capacity,
            mainTeacherId: c.mainTeacherId,
            classSubjects: {
              createMany: {
                data: c.classSubjects.map(({ subjectId, coefficient }) => ({
                  subjectId,
                  coefficient,
                })),
              },
            },
            staffAssignments: {
              createMany: {
                data: c.staffAssignments.map(({ staffId, subjectId }) => ({
                  staffId,
                  subjectId,
                })),
              },
            },
          },
        })
      ),
      ...missingTerms.map((t) =>
        prisma.term.create({
          data: {
            schoolYearId: toYearId,
            sectionId: t.sectionId,
            name: t.name,
            order: t.order,
            sequences: {
              createMany: {
                data: t.sequences.map(({ name, order }) => ({ name, order })),
              },
            },
          },
        })
      ),
    ]);
  } catch {
    return { error: "failed" as const };
  }

  await logAudit(profile, "copy_classes", "school_year", toYearId, {
    classes: missing.length,
    terms: missingTerms.length,
  });
  revalidatePath("/", "layout");
  return { success: true as const, count: missing.length };
}

const outcomesSchema = z
  .object({
    enrollmentId: z.string().min(1),
    outcome: z.enum(["promoted", "repeating", "leaving"]),
    /** Class of the next year; null for those who will not be there. */
    classId: z.string().min(1).nullable(),
  })
  .refine((d) => (d.outcome === "leaving" ? !d.classId : true))
  .refine((d) => (d.outcome === "repeating" ? !!d.classId : true))
  .array()
  .min(1)
  .max(300);
export type OutcomeValues = z.infer<typeof outcomesSchema>;

/** Records what becomes of the students of a class and enrolls them. */
export async function saveOutcomes(classId: string, values: OutcomeValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = outcomesSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { establishmentId } = profile;

  const klass = await prisma.class.findFirst({
    where: { id: classId, establishmentId },
    select: { schoolYearId: true },
  });
  const pair = klass && (await findYearPair(establishmentId, klass.schoolYearId));
  if (!pair?.to || pair.from.id !== klass!.schoolYearId) {
    return { error: "not_found" as const };
  }
  const year = pair.to;

  const [enrollments, targets] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      select: { id: true, studentId: true },
    }),
    prisma.class.findMany({
      where: { schoolYearId: year.id },
      select: { id: true },
    }),
  ]);
  const studentOf = new Map(enrollments.map((e) => [e.id, e.studentId]));
  const known = new Set(targets.map((c) => c.id));
  const rows = parsed.data;
  if (
    rows.some(
      (r) =>
        !studentOf.has(r.enrollmentId) || (r.classId && !known.has(r.classId))
    )
  ) {
    return { error: "invalid" as const };
  }

  const studentsOf = (list: OutcomeValues) =>
    list.map((r) => studentOf.get(r.enrollmentId)!);
  const inYear = (list: OutcomeValues) => ({
    schoolYearId: year.id,
    studentId: { in: studentsOf(list) },
  });
  const staying = rows.filter((r) => r.classId);
  const gone = rows.filter((r) => !r.classId);

  try {
    await prisma.$transaction([
      ...(["promoted", "repeating", "leaving"] as const).map((outcome) =>
        prisma.enrollment.updateMany({
          where: {
            id: {
              in: rows
                .filter((r) => r.outcome === outcome)
                .map((r) => r.enrollmentId),
            },
          },
          data: { outcome },
        })
      ),
      // Those already enrolled move, the others are added.
      ...[...new Set(staying.map((r) => r.classId!))].map((target) =>
        prisma.enrollment.updateMany({
          where: inYear(staying.filter((r) => r.classId === target)),
          data: { classId: target, status: "active" },
        })
      ),
      prisma.enrollment.createMany({
        data: staying.map((r) => ({
          studentId: studentOf.get(r.enrollmentId)!,
          classId: r.classId!,
          schoolYearId: year.id,
        })),
        skipDuplicates: true,
      }),
      // Once the year has started, leaving it must stay visible.
      year.isCurrent
        ? prisma.enrollment.updateMany({
            where: inYear(gone),
            data: { status: "withdrawn" },
          })
        : prisma.enrollment.deleteMany({ where: inYear(gone) }),
    ]);
  } catch {
    return { error: "failed" as const };
  }

  const count = (outcome: string) =>
    rows.filter((r) => r.outcome === outcome).length;
  await logAudit(profile, "year_outcome", "class", classId, {
    promoted: count("promoted"),
    repeating: count("repeating"),
    leaving: count("leaving"),
  });
  revalidatePath("/", "layout");
  return { success: true as const, enrolled: staying.length };
}
