import { createHash, timingSafeEqual } from "node:crypto";

const digest = (text: string) => createHash("sha256").update(text).digest();

/**
 * True for the scheduler only, which sends "Authorization: Bearer CRON_SECRET".
 * Without that variable nobody is let in: a forgotten setting must not open
 * these addresses to everyone.
 */
export function isScheduler(request: { headers: Headers }): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] refused: CRON_SECRET is not set");
    return false;
  }
  const sent = request.headers.get("authorization") ?? "";
  return timingSafeEqual(digest(sent), digest(`Bearer ${secret}`));
}
