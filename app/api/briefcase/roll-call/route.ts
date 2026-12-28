import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { saveRollCall } from "@/lib/roll-call";
import { scanTime } from "@/lib/teacher-attendance/rules";
import { keptRollSchema } from "@/lib/validation/briefcase";

/** A roll call taken in class. A route rather than an action: devices send what
 *  they kept offline later, when actions of an older version no longer exist. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (profile && outsideSchool(profile)) return new Response(null, { status: 403 });
  // Taken under another account of the same device: it waits for its author.
  if (!profile || request.headers.get("x-briefcase-user") !== profile.id) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (!ownsBriefcase(profile)) return new Response(null, { status: 403 });
  const parsed = keptRollSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { takenAt, sentAt, ...values } = parsed.data;
  const time = scanTime(new Date(takenAt), new Date(sentAt), new Date());
  const result = time.tooOld
    ? { error: "tooOld" as const }
    : await saveRollCall(profile, values, { takenAt: time.at });
  // The server is there but could not: worth another try later.
  const status = "error" in result && result.error === "unknown" ? 500 : 200;
  return Response.json(result, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
