"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, REGISTRAR_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { isJpeg } from "@/lib/jpeg";
import { hasFinancialEntries, trashStudent } from "@/lib/trash";
import {
  studentSchema,
  updateStudentSchema,
  guardianSchema,
  enrollmentStatusSchema,
  type StudentValues,
  type UpdateStudentValues,
  type GuardianValues,
  type EnrollmentStatusValues,
} from "@/lib/validation/students";

/** Two students of the school cannot share a matricule. */
const failure = (error: unknown) =>
  (error as { code?: string }).code === "P2002"
    ? ("duplicate" as const)
    : ("failed" as const);

export async function createStudent(values: StudentValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = studentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });
  if (!currentYear) return { error: "no_current_school_year" as const };

  let studentId: string;
  try {
    studentId = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          establishmentId: profile.establishmentId,
          matricule: parsed.data.matricule,
          firstName: parsed.data.first_name,
          lastName: parsed.data.last_name,
          dob: parsed.data.dob ? new Date(parsed.data.dob) : null,
          pob: parsed.data.pob || null,
          gender: parsed.data.gender || null,
          address: parsed.data.address || null,
          fatherName: parsed.data.father_name || null,
          motherName: parsed.data.mother_name || null,
        },
      });

      await tx.enrollment.create({
        data: {
          studentId: student.id,
          classId: parsed.data.class_id,
          schoolYearId: currentYear.id,
        },
      });

      return student.id;
    });
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "create", "student", studentId);
  revalidatePath("/", "layout");
  return { success: true as const, studentId };
}

export async function updateStudent(values: UpdateStudentValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = updateStudentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const existing = await prisma.student.findFirst({
    where: { id: parsed.data.id, establishmentId: profile.establishmentId },
    select: { id: true },
  });
  if (!existing) return { error: "not_found" as const };

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  try {
    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: parsed.data.id },
        data: {
          matricule: parsed.data.matricule,
          firstName: parsed.data.first_name,
          lastName: parsed.data.last_name,
          dob: parsed.data.dob ? new Date(parsed.data.dob) : null,
          pob: parsed.data.pob || null,
          gender: parsed.data.gender || null,
          address: parsed.data.address || null,
          fatherName: parsed.data.father_name || null,
          motherName: parsed.data.mother_name || null,
        },
      });

      if (currentYear) {
        const key = {
          studentId: parsed.data.id,
          schoolYearId: currentYear.id,
        };
        // Choosing a class enrolls a student who was not yet this year.
        await tx.enrollment.upsert({
          where: { studentId_schoolYearId: key },
          update: { classId: parsed.data.class_id },
          create: { ...key, classId: parsed.data.class_id },
        });
      }
    });
  } catch (error) {
    return { error: failure(error) };
  }

  await logAudit(profile, "update", "student", parsed.data.id);
  revalidatePath("/", "layout");
  return { success: true as const, studentId: parsed.data.id };
}

/** The browser sends about 40 KB. A whole class of them goes in one PDF. */
const MAX_PHOTO_BYTES = 200_000;

/** Sets the photo of the student's school card; without one, removes it. */
export async function saveStudentPhoto(studentId: string, formData: FormData) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const student = await prisma.student.findFirst({
    where: { id: studentId, establishmentId: profile.establishmentId },
    select: { id: true },
  });
  if (!student) return { error: "not_found" as const };

  const file = formData.get("photo");
  if (file === null) {
    await prisma.studentPhoto.deleteMany({ where: { studentId } });
  } else {
    if (!(file instanceof File) || file.size > MAX_PHOTO_BYTES) {
      return { error: "invalid" as const };
    }
    const data = new Uint8Array(await file.arrayBuffer());
    if (!isJpeg(data)) return { error: "invalid" as const };
    await prisma.studentPhoto.upsert({
      where: { studentId },
      create: { studentId, data },
      update: { data },
    });
  }

  await logAudit(
    profile,
    file === null ? "delete" : "update",
    "student_photo",
    studentId
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteStudent(studentId: string) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);

  const student = await prisma.student.findFirst({
    where: { id: studentId, establishmentId: profile.establishmentId },
    select: { id: true },
  });
  if (!student) return { error: "not_found" as const };
  if (await hasFinancialEntries(studentId)) {
    return { error: "has_payments" as const };
  }

  try {
    if (!(await trashStudent(profile, studentId))) {
      return { error: "not_found" as const };
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "delete", "student", studentId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function addGuardian(values: GuardianValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = guardianSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let guardianId: string;
  try {
    guardianId = await prisma.$transaction(async (tx) => {
      const guardian = await tx.guardian.create({
        data: {
          establishmentId: profile.establishmentId,
          firstName: parsed.data.first_name,
          lastName: parsed.data.last_name,
          phone: parsed.data.phone || null,
          email: parsed.data.email || null,
        },
      });

      await tx.studentGuardian.create({
        data: {
          studentId: parsed.data.student_id,
          guardianId: guardian.id,
          relationship: parsed.data.relationship,
          isPrimary: parsed.data.is_primary ?? false,
        },
      });

      return guardian.id;
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "guardian", guardianId, {
    student_id: parsed.data.student_id,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function updateEnrollmentStatus(values: EnrollmentStatusValues) {
  const profile = await requireActionProfile(...REGISTRAR_ROLES);
  const parsed = enrollmentStatusSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  try {
    await prisma.enrollment.update({
      where: { id: parsed.data.enrollment_id },
      data: { status: parsed.data.status },
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(
    profile,
    "update_status",
    "enrollment",
    parsed.data.enrollment_id,
    { status: parsed.data.status }
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}
