import type { UserRole } from "@/lib/generated/prisma/client";

export const ADMIN_ROLES: UserRole[] = ["super_admin", "direction"];
/** Who sees the bursar's space: the administration follows, the bursar acts. */
export const FINANCE_ROLES: UserRole[] = ["super_admin", "direction", "intendant"];
/** Who takes money in and pays it out. */
export const CASHIER_ROLES: UserRole[] = ["intendant"];
/** Who records class council decisions and conduct on report cards. */
export const COUNCIL_ROLES: UserRole[] = ["super_admin", "direction", "censeur"];
/** Who writes in the school calendar. */
export const CALENDAR_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
];
/** Kept in the database for what these accounts wrote; they no longer sign in
 *  and nobody is given such a role any more. */
export const RETIRED_ROLES: UserRole[] = ["secretariat"];
export const INTERNAL_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "enseignant",
];

/** Who an account may start a conversation with. The bursar and the families
 *  talk about fees, the bursar and the administration about everything; the
 *  bursar has nothing to do with pupils or teachers. */
export function contactRoles(role: UserRole): UserRole[] {
  if (role === "intendant") return [...ADMIN_ROLES, "parent"];
  if (role === "parent") return [...INTERNAL_ROLES, "intendant"];
  if (!INTERNAL_ROLES.includes(role)) return INTERNAL_ROLES;
  const everyone: UserRole[] = [
    ...INTERNAL_ROLES,
    "eleve",
    "parent",
    "inspecteur",
  ];
  return ADMIN_ROLES.includes(role) ? [...everyone, "intendant"] : everyone;
}
