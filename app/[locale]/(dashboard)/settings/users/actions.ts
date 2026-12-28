"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { actionFailed } from "@/lib/action-error";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import {
  canGiveRole,
  canManageRole,
  mapCreateError,
  RELATIONSHIP_LABELS,
  STAFF_POSITIONS,
} from "@/lib/accounts";
import { schoolToday } from "@/lib/attendance";
import { deleteSecondFactor } from "@/lib/auth/second-factor";
import { logAudit } from "@/lib/audit";
import { RETIRED_ROLES } from "@/lib/roles";
import { trashUser } from "@/lib/trash";
import { passwordSchema } from "@/lib/validation/auth";
import {
  changeRoleSchema,
  createUserAccountSchema,
  NEW_STAFF,
  newLinkedRecordSchema,
  type ChangeRoleValues,
  type CreateUserAccountValues,
  type NewLinkedRecordValues,
} from "@/lib/validation/users";

type LinkField = "staffId" | "studentId" | "guardianId";

/** The link column a role is backed by (guardian for parents, student for
 *  pupils, staff for every internal role). */
function linkFieldForRole(role: UserRole): LinkField {
  if (role === "parent") return "guardianId";
  if (role === "eleve") return "studentId";
  return "staffId";
}

export async function createUserAccount(values: CreateUserAccountValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = createUserAccountSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { role } = parsed.data;
  if (!canGiveRole(profile, role)) return { error: "forbidden" as const };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  // Only ever persist the link that belongs to the selected role, so a link
  // left over in the form from a previous role choice can't leak through.
  const isInspector = role === "inspecteur";
  const isStaff = role !== "eleve" && role !== "parent" && !isInspector;
  const today = schoolToday();
  const endsOn = parsed.data.ends_on;
  if (isInspector && endsOn && endsOn < today) {
    return { error: "invalid" as const };
  }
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
          ...(isInspector
            ? {
                displayName: parsed.data.display_name,
                inspectorAccess: {
                  create: {
                    startsOn: new Date(today),
                    endsOn: endsOn ? new Date(endsOn) : null,
                    grantedById: profile.id,
                  },
                },
              }
            : {}),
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
  await logAudit(profile, "create", "user_account", userId, {
    role,
    ...(isInspector ? { endsOn: endsOn || null } : {}),
  });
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

/** For someone who has lost both their phone and their recovery codes. */
export async function resetSecondFactor(userId: string) {
  const profile = await requireActionProfile("super_admin");
  // Their own takes the password and a code (account/second-factor-actions.ts).
  if (userId === profile.id) return { error: "forbidden" as const };
  const user = await findScopedUser(profile, userId);
  if (!user || !(await deleteSecondFactor(userId))) return { error: "not_found" as const };
  await logAudit(profile, "remove_second_factor", "user_account", userId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Closes an account, or opens it again. Its open sessions end at once: every
 *  page and action reads the account (auth.ts). */
export async function setUserDisabled(userId: string, disabled: boolean) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  // Also keeps at least one super_admin: only another one can close theirs.
  if (userId === profile.id) return { error: "self_disable" as const };
  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };

  // It would not sign in: it needs another role first.
  if (disabled !== true && RETIRED_ROLES.includes(user.role)) {
    return { error: "retired_role" as const };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { disabledAt: disabled === true ? new Date() : null },
  });
  await logAudit(
    profile,
    disabled === true ? "disable" : "enable",
    "user_account",
    userId,
    { role: user.role }
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Gives an account another role. The record behind it is kept when the new
 *  role uses the same kind (staff to staff); otherwise it is unlinked, and
 *  "needsLink" asks for a new one. */
export async function changeUserRole(userId: string, values: ChangeRoleValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = changeRoleSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  // Also keeps at least one super_admin: only another one can demote them.
  if (userId === profile.id) return { error: "self_role" as const };

  const { role, section_scope } = parsed.data;
  const user = await prisma.user.findFirst({
    where: { id: userId, establishmentId: profile.establishmentId },
    select: {
      role: true,
      staffId: true,
      staff: { select: { position: true } },
    },
  });
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role) || !canGiveRole(profile, role)) {
    return { error: "forbidden" as const };
  }

  const sameRecord = linkFieldForRole(user.role) === linkFieldForRole(role);
  // Parents read the position on roll calls: one that only named the old role,
  // with or without a subject, follows the new one. A custom one is kept.
  const position = user.staff?.position;
  const oldPosition = STAFF_POSITIONS[user.role] ?? user.role;
  const followsRole =
    position === oldPosition || !!position?.startsWith(`${oldPosition} (`);

  try {
    const changed = await prisma.$transaction(async (db) => {
      const { count } = await db.user.updateMany({
        where: { id: userId, role: user.role },
        data: {
          role,
          sectionScope:
            role === "censeur" && section_scope !== "BOTH"
              ? section_scope
              : null,
          ...(sameRecord
            ? {}
            : { staffId: null, studentId: null, guardianId: null }),
        },
      });
      if (count === 0) return false;
      if (sameRecord && user.staffId && followsRole && role !== user.role) {
        await db.staff.update({
          where: { id: user.staffId },
          data: { position: STAFF_POSITIONS[role] ?? role },
        });
      }
      return true;
    });
    if (!changed) return { error: "not_found" as const };
  } catch (error) {
    console.error("change_role_failed", error);
    return { error: "unknown" as const };
  }

  await logAudit(profile, "change_role", "user_account", userId, {
    from: user.role,
    to: role,
  });
  revalidatePath("/", "layout");
  return {
    success: true as const,
    needsLink: !sameRecord || (role === "enseignant" && !user.staffId),
  };
}

export async function relinkUserAccount(userId: string, linkId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (!linkId) return { error: "invalid" as const };

  const user = await findScopedUser(profile, userId);
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };
  // Inspectors do not belong to the staff.
  if (user.role === "inspecteur") return { error: "invalid" as const };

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

/** Creates the staff or guardian record of an existing account and links it. */
export async function createLinkedRecord(
  userId: string,
  values: NewLinkedRecordValues
) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = newLinkedRecordSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { establishmentId } = profile;
  const user = await prisma.user.findFirst({
    where: { id: userId, establishmentId },
    select: { role: true, email: true, preferredLocale: true },
  });
  if (!user) return { error: "not_found" as const };
  if (!canManageRole(profile, user.role)) return { error: "forbidden" as const };
  // Pupils are created by enrolling them, never from their account.
  if (user.role === "eleve" || user.role === "inspecteur") {
    return { error: "invalid" as const };
  }

  const isParent = user.role === "parent";
  const { relationship } = parsed.data;
  const studentIds = isParent ? [...new Set(parsed.data.student_ids)] : [];
  if (isParent) {
    if (!relationship || studentIds.length === 0) {
      return { error: "invalid" as const };
    }
    const found = await prisma.student.count({
      where: { id: { in: studentIds }, establishmentId },
    });
    if (found !== studentIds.length) return { error: "invalid" as const };
  }

  const person = {
    establishmentId,
    lastName: parsed.data.last_name,
    firstName: parsed.data.first_name,
    email: user.email,
  };
  let recordId: string;
  try {
    recordId = await prisma.$transaction(async (db) => {
      const record = isParent
        ? await db.guardian.create({ data: person })
        : await db.staff.create({
            data: { ...person, position: STAFF_POSITIONS[user.role] ?? user.role },
          });
      const label = RELATIONSHIP_LABELS[relationship ?? "guardian"];
      for (const studentId of studentIds) {
        const isPrimary =
          (await db.studentGuardian.count({ where: { studentId } })) === 0;
        await db.studentGuardian.create({
          data: {
            studentId,
            guardianId: record.id,
            relationship: user.preferredLocale === "en" ? label.en : label.fr,
            isPrimary,
          },
        });
      }
      await db.user.update({
        where: { id: userId },
        data: {
          staffId: isParent ? null : record.id,
          studentId: null,
          guardianId: isParent ? record.id : null,
        },
      });
      return record.id;
    });
  } catch (error) {
    return { error: mapCreateError(error) };
  }

  await logAudit(profile, "create", isParent ? "guardian" : "staff", recordId);
  await logAudit(profile, "relink", "user_account", userId, {
    field: linkFieldForRole(user.role),
  });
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
    if (!(await trashUser(profile, userId))) return { error: "not_found" as const };
  } catch (error) {
    return actionFailed(error);
  }

  await logAudit(profile, "delete", "user_account", userId, { role: user.role });
  revalidatePath("/", "layout");
  return { success: true as const };
}
