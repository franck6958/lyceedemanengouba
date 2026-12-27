import type { UserRole } from "@/lib/generated/prisma/client";

export const ADMIN_ROLES: UserRole[] = ["super_admin", "direction"];
export const REGISTRAR_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "secretariat",
];
/** Who records class council decisions and conduct on report cards. */
export const COUNCIL_ROLES: UserRole[] = ["super_admin", "direction", "censeur"];
/** Who writes in the school calendar. */
export const CALENDAR_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
];
export const INTERNAL_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
  "enseignant",
];
