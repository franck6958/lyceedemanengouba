import { getSessionProfile } from "@/lib/auth/session";
import { getFeed } from "@/lib/notifications/feed";

/** Polled by the notification bell. */
export async function GET() {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json(await getFeed(profile), {
    headers: { "Cache-Control": "no-store" },
  });
}
