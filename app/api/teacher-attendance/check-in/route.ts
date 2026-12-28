import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { deliver } from "@/lib/teacher-attendance/outbox";
import { checkIn } from "@/lib/teacher-attendance/service";

const schema = z.object({
  id: z.uuid(),
  code: z.string().min(15).max(80),
  scannedAt: z.iso.datetime(),
  sentAt: z.iso.datetime(),
  device: z.string().min(16).max(80),
  position: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0),
    })
    .nullable(),
});

/** A scan. A route rather than an action: devices send what they kept offline
 *  later, when actions of an older version no longer exist. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (profile && outsideSchool(profile)) return new Response(null, { status: 403 });
  // Scanned under another account of the same device: it waits for its owner.
  if (!profile || request.headers.get("x-check-in-user") !== profile.id) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { answer, messages } = await checkIn(profile, parsed.data);
  after(() => deliver(messages));
  revalidatePath("/", "layout");
  return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
}
