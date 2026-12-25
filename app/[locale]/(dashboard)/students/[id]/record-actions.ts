"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { INTERNAL_ROLES, requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { mayEditStudent } from "@/lib/student-access";
import {
  studentDetailsSchema,
  updateGuardianSchema,
  type StudentDetailsValues,
  type UpdateGuardianValues,
} from "@/lib/validation/students";

/** Corrects what the "Informations" card shows. The name, the matricule, the
 *  class and the photo stay with the administration (updateStudent). */
export async function updateStudentDetails(values: StudentDetailsValues) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  const parsed = studentDetailsSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { id, ...details } = parsed.data;
  if (!(await mayEditStudent(profile, id))) {
    return { error: "forbidden" as const };
  }

  await prisma.student.update({
    where: { id },
    data: {
      dob: details.dob ? new Date(details.dob) : null,
      pob: details.pob || null,
      gender: details.gender || null,
      address: details.address || null,
      fatherName: details.father_name || null,
      motherName: details.mother_name || null,
    },
  });
  await logAudit(profile, "update", "student", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function updateGuardian(values: UpdateGuardianValues) {
  const profile = await requireActionProfile(...INTERNAL_ROLES);
  const parsed = updateGuardianSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const { student_id: studentId, guardian_id: guardianId } = parsed.data;
  if (!(await mayEditStudent(profile, studentId))) {
    return { error: "forbidden" as const };
  }
  // Only a parent of this very student.
  const key = { studentId_guardianId: { studentId, guardianId } };
  const link = await prisma.studentGuardian.findUnique({ where: key });
  if (!link) return { error: "not_found" as const };

  const becomesPrimary = parsed.data.is_primary === true && !link.isPrimary;
  await prisma.$transaction([
    prisma.guardian.update({
      where: { id: guardianId },
      data: {
        firstName: parsed.data.first_name,
        lastName: parsed.data.last_name,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
      },
    }),
    // A student has a single main contact.
    ...(becomesPrimary
      ? [
          prisma.studentGuardian.updateMany({
            where: { studentId },
            data: { isPrimary: false },
          }),
        ]
      : []),
    prisma.studentGuardian.update({
      where: key,
      data: {
        relationship: parsed.data.relationship,
        ...(becomesPrimary && { isPrimary: true }),
      },
    }),
  ]);
  await logAudit(profile, "update", "guardian", guardianId, {
    student_id: studentId,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
