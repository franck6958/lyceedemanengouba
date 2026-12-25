import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/session";
import { GATE_ROLES, passGate } from "@/lib/gate";

const schema = z.union([
  z.object({
    token: z.string().min(15).max(80),
    at: z.iso.datetime().transform((at) => new Date(at)),
  }),
  z.object({
    matricule: z.string().trim().min(1).max(60),
    confirmed: z.boolean(),
  }),
]);

/** One passage at the gate. A route rather than an action: cards follow each
 *  other quickly, and actions wait for one another. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (!GATE_ROLES.includes(profile.role)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  return Response.json(await passGate(profile, parsed.data), {
    headers: { "Cache-Control": "no-store" },
  });
}
