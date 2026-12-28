"use server";

import { revalidatePath } from "next/cache";
import { actionFailed } from "@/lib/action-error";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  staffSchema,
  staffAssignmentSchema,
  type StaffValues,
  type StaffAssignmentValues,
} from "@/lib/validation/staff";

const staffData = (v: StaffValues) => ({
  firstName: v.first_name,
  lastName: v.last_name,
  phone: v.phone || null,
  email: v.email || null,
  position: v.position,
  civility: v.civility || null,
});

export async function createStaff(values: StaffValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = staffSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const staff = await prisma.staff.create({
    data: {
      establishmentId: profile.establishmentId,
      ...staffData(parsed.data),
    },
  });

  await logAudit(profile, "create", "staff", staff.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function updateStaff(id: string, values: StaffValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = staffSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { count } = await prisma.staff.updateMany({
    where: { id: String(id), establishmentId: profile.establishmentId },
    data: staffData(parsed.data),
  });
  if (count === 0) return { error: "invalid" as const };

  await logAudit(profile, "update", "staff", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function addStaffAssignment(values: StaffAssignmentValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = staffAssignmentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  await prisma.staffAssignment.create({
    data: {
      staffId: parsed.data.staff_id,
      subjectId: parsed.data.subject_id,
      classId: parsed.data.class_id,
    },
  });

  await logAudit(profile, "create", "staff_assignment", parsed.data.staff_id, {
    subject_id: parsed.data.subject_id,
    class_id: parsed.data.class_id,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function removeStaffAssignment(
  staffId: string,
  subjectId: string,
  classId: string
) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  try {
    await prisma.staffAssignment.delete({
      where: {
        staffId_subjectId_classId: { staffId, subjectId, classId },
      },
    });
  } catch (error) {
    return actionFailed(error);
  }

  await logAudit(profile, "delete", "staff_assignment", staffId, {
    subject_id: subjectId,
    class_id: classId,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
