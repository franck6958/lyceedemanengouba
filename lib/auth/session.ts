import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { decode } from "next-auth/jwt";
import { getLocale } from "next-intl/server";
import { forbidden } from "next/navigation";
import type { SectionCode, UserRole } from "@/lib/generated/prisma/client";
import { auth, refreshToken } from "@/auth";
import { redirect } from "@/i18n/navigation";

export type { UserRole };
export {
  ADMIN_ROLES,
  CASHIER_ROLES,
  COUNCIL_ROLES,
  FINANCE_ROLES,
  INTERNAL_ROLES,
} from "@/lib/roles";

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
  const renewed = await decode({
    token: cookie.value,
    secret: process.env.AUTH_SECRET!,
    salt: cookie.name,
  }).catch(() => null);
  // The comparison above can be misled by a cookie written another way: only
  // the account says whether the session is still good.
  const token = renewed && (await refreshToken(renewed));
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

/** Page-level guard: redirects to /login if there is no session. For what every
 *  account has, the bursar included; anything else takes requireSession. */
export async function requireAccount(): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) {
    const locale = await getLocale();
    redirect({ href: { pathname: "/login", query: { expired: "1" } }, locale });
  }
  return profile!;
}

/** Page-level guard for the school's pages. The bursar is refused (403) unless
 *  a page names them, so that a new page is closed to them from the start. */
export async function requireSession(): Promise<SessionProfile> {
  const profile = await requireAccount();
  if (profile.role === "intendant") forbidden();
  return profile;
}

/** Guard of the bursar's space, pages and files: 403 for any other role. */
export async function requireFinance(
  ...allowed: UserRole[]
): Promise<SessionProfile> {
  const profile = await requireAccount();
  if (!allowed.includes(profile.role)) forbidden();
  return profile;
}

/** Page-level guard: redirects to /dashboard if the role isn't allowed. */
export async function requireRole(
  ...allowed: UserRole[]
): Promise<SessionProfile> {
  const profile = await requireAccount();
  if (!allowed.includes(profile.role)) {
    if (profile.role === "intendant") forbidden();
    const locale = await getLocale();
    redirect({ href: "/dashboard", locale });
  }
  return profile;
}

/** Server Action guard: answers 403 instead of redirecting mid-mutation. */
export function assertRole(profile: SessionProfile, ...allowed: UserRole[]) {
  if (!allowed.includes(profile.role)) forbidden();
}

/** For API routes open to any account of the school: not to the bursar. */
export const outsideSchool = (profile: SessionProfile) =>
  profile.role === "intendant";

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
