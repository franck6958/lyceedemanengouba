import "server-only";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import type { SectionCode, UserRole } from "@/lib/generated/prisma/client";
import { auth } from "@/auth";
import { redirect } from "@/i18n/navigation";

export type { UserRole };

export type SessionProfile = {
  id: string;
  email: string | null;
  establishmentId: string;
  role: UserRole;
  sectionScope: SectionCode | null;
  staffId: string | null;
  studentId: string | null;
  guardianId: string | null;
  preferredLocale: string;
};

export class ForbiddenError extends Error {}

/** Cached for the request: the layout and the page both need it. */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const session = await auth();
  if (!session?.user) return null;

  return {
    id: session.user.id,
    email: session.user.email ?? null,
    establishmentId: session.user.establishmentId,
    role: session.user.role,
    sectionScope: session.user.sectionScope,
    staffId: session.user.staffId,
    studentId: session.user.studentId,
    guardianId: session.user.guardianId,
    preferredLocale: session.user.preferredLocale,
  };
});

/** Page-level guard: redirects to /login if there is no session. */
export async function requireSession(): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) {
    const locale = await getLocale();
    redirect({ href: { pathname: "/login", query: { expired: "1" } }, locale });
  }
  return profile!;
}

/** Page-level guard: redirects to /dashboard if the role isn't allowed. */
export async function requireRole(
  ...allowed: UserRole[]
): Promise<SessionProfile> {
  const profile = await requireSession();
  if (!allowed.includes(profile.role)) {
    const locale = await getLocale();
    redirect({ href: "/dashboard", locale });
  }
  return profile;
}

/** Server Action guard: throws instead of redirecting mid-mutation. */
export function assertRole(profile: SessionProfile, ...allowed: UserRole[]) {
  if (!allowed.includes(profile.role)) {
    throw new ForbiddenError("Accès refusé pour ce rôle.");
  }
}

/** Server Action guard: fetches the session and enforces a role in one call. */
export async function requireActionProfile(
  ...allowed: UserRole[]
): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) {
    throw new ForbiddenError("Non authentifié.");
  }
  assertRole(profile, ...allowed);
  return profile;
}

export const ADMIN_ROLES: UserRole[] = ["super_admin", "direction"];
export const REGISTRAR_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "secretariat",
];
/** Who records class council decisions and conduct on report cards. */
export const COUNCIL_ROLES: UserRole[] = ["super_admin", "direction", "censeur"];
export const INTERNAL_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
  "enseignant",
];
