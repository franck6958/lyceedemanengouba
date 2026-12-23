"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { passwordSchema } from "@/lib/validation/auth";
import {
  createUserAccountSchema,
  NEW_STAFF,
  type CreateUserAccountValues,
} from "@/lib/validation/users";

/** Only a super_admin may create or manage super_admin accounts; otherwise
 *  the direction could take over one and gain its rights. */
function canManageRole(profile: { role: UserRole }, role: UserRole): boolean {
  return role !== "super_admin" || profile.role === "super_admin";
}

type LinkField = "staffId" | "studentId" | "guardianId";

/** The link column a role is backed by (guardian for parents, student for
 *  pupils, staff for every internal role). */
function linkFieldForRole(role: UserRole): LinkField {
  if (role === "parent") return "guardianId";
  if (role === "eleve") return "studentId";
  return "staffId";
}

/** Position given to a staff record created together with its account. */
const STAFF_POSITIONS: Partial<Record<UserRole, string>> = {
  super_admin: "Administrateur",
  direction: "Direction",
  censeur: "Censeur",
  secretariat: "Secrétariat",
  enseignant: "Enseignant",
};

/** Map a Prisma unique-constraint failure to a stable, translatable error code. */
function mapCreateError(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    // Where the violated constraint is named depends on the Prisma driver
    // adapter, so look for the column anywhere in the metadata.
    const meta = JSON.stringify((error as { meta?: unknown }).meta ?? "");
    if (meta.includes("email")) return "email_taken";
    if (meta.includes("staffId")) return "staff_linked";
    if (meta.includes("studentId")) return "student_linked";
    if (meta.includes("guardianId")) return "guardian_linked";
  }
  return "unknown";
}

export async function createUserAccount(values: CreateUserAccountValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = createUserAccountSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { role } = parsed.data;
  if (!canManageRole(profile, role)) return { error: "forbidden" as const };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  // Only ever persist the link that belongs to the selected role, so a link
  // left over in the form from a previous role choice can't leak through.
  const isStaff = role !== "eleve" && role !== "parent";
  let userId: string;
  let newStaffId: string | null = null;
  try {
    // One transaction: if the account can't be created (e-mail already used),
    // no orphan staff record is left behind.
    const created = await prisma.$transaction(async (db) => {
      let staffId = isStaff ? parsed.data.staff_id || null : null;
      const createsStaff = staffId === NEW_STAFF;
      if (createsStaff) {
        const staff = await db.staff.create({
          data: {
            establishmentId: profile.establishmentId,
            lastName: parsed.data.staff_last_name!,
            firstName: parsed.data.staff_first_name!,
            email: parsed.data.email,
            position: STAFF_POSITIONS[role] ?? role,
          },
        });
        staffId = staff.id;
      }
      const user = await db.user.create({
        data: {
          email: parsed.data.email,
          passwordHash,
          establishmentId: profile.establishmentId,
          role,
          sectionScope:
            parsed.data.section_scope && parsed.data.section_scope !== "BOTH"
              ? parsed.data.section_scope
              : null,
          staffId,
          studentId: role === "eleve" ? parsed.data.student_id || null : null,
          guardianId: role === "parent" ? parsed.data.guardian_id || null : null,
        },
      });
      return { userId: user.id, newStaffId: createsStaff ? staffId : null };
    });
    userId = created.userId;
    newStaffId = created.newStaffId;
  } catch (error) {
    return { error: mapCreateError(error) };
  }

  if (newStaffId) await logAudit(profile, "create", "staff", newStaffId);
  await logAudit(profile, "create", "user_account", userId, { role });
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Find a user inside the caller's establishment, or return null. */
async function findScopedUser(profile: { establishmentId: string }, userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, establishmentId: profile.establishmentId },
    select: { id: true, role: true },
  });
}

export async function resetUserPassword(userId: string, password: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { error: "weak_password" as const };

  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };

  const passwordHash = await bcrypt.hash(parsed.data, 12);
  // A fresh password also clears any failed-attempt lockout.
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
  });

  await logAudit(profile, "reset_password", "user_account", userId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function unlockUserAccount(userId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };

  await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  await logAudit(profile, "unlock", "user_account", userId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function relinkUserAccount(userId: string, linkId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (!linkId) return { error: "invalid" as const };

  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };

  const field = linkFieldForRole(user.role);
  const scope = { establishmentId: profile.establishmentId };
  const target =
    field === "guardianId"
      ? await prisma.guardian.findFirst({ where: { id: linkId, ...scope }, select: { id: true } })
      : field === "studentId"
        ? await prisma.student.findFirst({ where: { id: linkId, ...scope }, select: { id: true } })
        : await prisma.staff.findFirst({ where: { id: linkId, ...scope }, select: { id: true } });
  if (!target) return { error: "not_found" as const };

  // Clear every link column, then set the one this role uses — keeps the row
  // consistent even if a stale link was left from a previous role.
  const data: { staffId: string | null; studentId: string | null; guardianId: string | null } = {
    staffId: null,
    studentId: null,
    guardianId: null,
  };
  data[field] = linkId;

  try {
    await prisma.user.update({ where: { id: userId }, data });
  } catch (error) {
    return { error: mapCreateError(error) };
  }

  await logAudit(profile, "relink", "user_account", userId, { field });
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function deleteUserAccount(userId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (userId === profile.id) return { error: "self_delete" as const };

  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };

  // Never delete the last super_admin — it would lock everyone out of admin.
  if (user.role === "super_admin") {
    const admins = await prisma.user.count({
      where: { establishmentId: profile.establishmentId, role: "super_admin" },
    });
    if (admins <= 1) return { error: "last_admin" as const };
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "delete", "user_account", userId, { role: user.role });
  revalidatePath("/", "layout");
  return { success: true as const };
}
