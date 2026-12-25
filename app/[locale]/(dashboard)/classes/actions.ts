"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, REGISTRAR_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { refreshHonourCertificates } from "@/lib/honour-certificates";
import {
  subjectSchema,
  classSchema,
  classSubjectSchema,
  type SubjectValues,
  type ClassValues,
  type ClassSubjectValues,
} from "@/lib/validation/classes";

/** A section cannot have the same subject, or the same class in a year, twice. */
const failure = (error: unknown) =>
  (error as { code?: string }).code === "P2002"
    ? ("duplicate" as const)
    : ("failed" as const);

export async function createSubject(values: SubjectValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = subjectSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let subject: { id: string };
  try {
    subject = await prisma.subject.create({
      data: {
        establishmentId: profile.establishmentId,
        sectionId: parsed.data.section_id,
        nameFr: parsed.data.name_fr,
        nameEn: parsed.data.name_en,
        code: parsed.data.code || null,
      },
    });
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "create", "subject", subject.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function createClass(values: ClassValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = classSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  if (!currentYear) {
    return { error: "no_current_school_year" as const };
  }

  let klass: { id: string };
  try {
    klass = await prisma.class.create({
      data: {
        establishmentId: profile.establishmentId,
        sectionId: parsed.data.section_id,
        schoolYearId: currentYear.id,
        name: parsed.data.name,
        level: parsed.data.level,
        capacity: parsed.data.capacity,
      },
    });
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "create", "class", klass.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function addClassSubject(values: ClassSubjectValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = classSubjectSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  await prisma.classSubject.create({
    data: {
      classId: parsed.data.class_id,
      subjectId: parsed.data.subject_id,
      coefficient: parsed.data.coefficient,
    },
  });

  await logAudit(profile, "create", "class_subject", parsed.data.class_id, {
    subject_id: parsed.data.subject_id,
  });
  // Coefficients weigh in the averages.
  after(() => refreshHonourCertificates(parsed.data.class_id));
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function removeClassSubject(classId: string, subjectId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  try {
    await prisma.classSubject.delete({
      where: { classId_subjectId: { classId, subjectId } },
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "delete", "class_subject", classId, {
    subject_id: subjectId,
  });
  after(() => refreshHonourCertificates(classId));
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Sets (or clears, with null) the main teacher printed on report cards. */
export async function setMainTeacher(classId: string, staffId: string | null) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const scope = { establishmentId: profile.establishmentId };

  if (staffId) {
    const staff = await prisma.staff.findFirst({
      where: { id: staffId, ...scope },
      select: { id: true },
    });
    if (!staff) return { error: "not_found" as const };
  }

  const { count } = await prisma.class.updateMany({
    where: { id: classId, ...scope },
    data: { mainTeacherId: staffId },
  });
  if (count === 0) return { error: "not_found" as const };

  await logAudit(profile, "update", "class_main_teacher", classId, { staffId });
  revalidatePath("/", "layout");
  return { success: true as const };
}
