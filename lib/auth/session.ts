import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { decode } from "next-auth/jwt";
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

/**
 * The session an action has just renewed. The page is drawn again in the same
 * request, where auth() still reads the cookie the browser sent: after a
 * password change, that one is no longer valid.
 */
async function renewedSession(): Promise<SessionProfile | null> {
  const sent = (await headers()).get("cookie") ?? "";
  const cookie = (await cookies())
    .getAll()
    .find((c) => /^(__Secure-)?authjs\.session-token$/.test(c.name));
  if (!cookie?.value || sent.includes(cookie.value)) return null;
  const token = await decode({
    token: cookie.value,
    secret: process.env.AUTH_SECRET!,
    salt: cookie.name,
  }).catch(() => null);
  if (!token?.sub) return null;
  return {
    id: token.sub,
    email: token.email ?? null,
    establishmentId: token.establishmentId,
    role: token.role,
    sectionScope: token.sectionScope,
    staffId: token.staffId,
    studentId: token.studentId,
    guardianId: token.guardianId,
    preferredLocale: token.preferredLocale,
  };
}

/** Cached for the request: the layout and the page both need it. */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const session = await auth();
  if (!session?.user) return renewedSession();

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
