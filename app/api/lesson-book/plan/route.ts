import { getSessionProfile } from "@/lib/auth/session";
import { getOfflineSessions } from "@/lib/lesson-book/queries";
import type { OfflinePlan } from "@/lib/lesson-book/types";

/** What a teacher's device keeps to write without network. */
export async function GET(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (profile.role !== "enseignant" || !profile.staffId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const locale =
    new URL(request.url).searchParams.get("locale") === "en" ? "en" : "fr";
  const plan: OfflinePlan = {
    userId: profile.id,
    preparedAt: new Date().toISOString(),
    sessions: await getOfflineSessions(profile, locale),
  };
  return Response.json(plan, { headers: { "Cache-Control": "no-store" } });
}
