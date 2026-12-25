import { getSessionProfile } from "@/lib/auth/session";
import { touchPresence } from "@/lib/messaging";
import { getFeed } from "@/lib/notifications/feed";

/** Polled by the notification bell. */
export async function GET() {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const [feed] = await Promise.all([
    getFeed(profile),
    touchPresence(profile.id),
  ]);
  return Response.json(feed, {
    headers: { "Cache-Control": "no-store" },
  });
}
