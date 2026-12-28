import type { UserRole } from "@/lib/generated/prisma/client";

/** Only a super_admin may create or manage super_admin accounts; otherwise
 *  the direction could take over one and gain its rights. */
export function canManageRole(profile: { role: UserRole }, role: UserRole): boolean {
  return role !== "super_admin" || profile.role === "super_admin";
}

/** Only a super_admin makes an account of the direction: a stolen account of
 *  the direction must not be able to leave another one behind. */
export const canGiveRole = (profile: { role: UserRole }, role: UserRole): boolean =>
  profile.role === "super_admin" || (role !== "super_admin" && role !== "direction");

/** Position given to a staff record created together with its account. */
export const STAFF_POSITIONS: Partial<Record<UserRole, string>> = {
  super_admin: "Administrateur",
  direction: "Direction",
  censeur: "Censeur",
  secretariat: "Secrétariat",
  enseignant: "Enseignant",
  intendant: "Intendant",
};

/** How a guardian's relationship to a pupil is written on the record. */
export const RELATIONSHIP_LABELS: Record<string, { fr: string; en: string }> = {
  mother: { fr: "Mère", en: "Mother" },
  father: { fr: "Père", en: "Father" },
  guardian: { fr: "Tuteur", en: "Guardian" },
};

/** Map a Prisma unique-constraint failure to a stable, translatable error code. */
export function mapCreateError(error: unknown): string {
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
