import type { UserRole } from "@/lib/generated/prisma/client";

const HOUR = 3600;
const DAY = 24 * HOUR;

/** Families, and the cookie itself (auth.config.ts). */
export const MAX_IDLE = 30 * DAY;

/** Seconds a session lasts without a page being opened. */
const IDLE: Partial<Record<UserRole, number>> = {
  super_admin: 12 * HOUR,
  direction: 12 * HOUR,
  censeur: 12 * HOUR,
  intendant: 12 * HOUR,
  inspecteur: 12 * HOUR,
  enseignant: 7 * DAY,
};

/** `iat` is written each time a page renews the cookie. */
export function isIdle(role: UserRole, iat: number | undefined): boolean {
  return !iat || Date.now() / 1000 - iat > (IDLE[role] ?? MAX_IDLE);
}
