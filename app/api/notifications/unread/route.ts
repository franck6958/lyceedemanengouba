import { after } from "next/server";
import { getSessionProfile, INTERNAL_ROLES, outsideSchool } from "@/lib/auth/session";
import { touchPresence } from "@/lib/messaging";
import { getFeed } from "@/lib/notifications/feed";
import { tick } from "@/lib/teacher-attendance/tick";

/** Polled by the notification bell. */
export async function GET() {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (outsideSchool(profile)) return new Response(null, { status: 403 });
  const [feed] = await Promise.all([
    getFeed(profile),
    touchPresence(profile.id),
  ]);
  // Any member of staff with the application open keeps the clock of the
  // teachers' attendance going, between two calls of the scheduler.
  if (INTERNAL_ROLES.includes(profile.role)) {
    after(() => tick(profile.establishmentId));
  }
  return Response.json(feed, {
    headers: { "Cache-Control": "no-store" },
  });
}
