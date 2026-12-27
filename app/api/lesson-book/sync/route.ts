import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { archiveVersion, saveSession } from "@/lib/lesson-book/service";
import type { SessionPayload } from "@/lib/validation/lesson-book";

const keepSchema = z.object({ archive: z.string().min(1), values: z.unknown() });

/** Saves a session. A route rather than an action: devices send what they kept
 *  offline days later, when actions of an older version no longer exist. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (profile && outsideSchool(profile)) return new Response(null, { status: 403 });
  // Written under another account of the same device: it waits for its author.
  if (!profile || request.headers.get("x-lesson-book-user") !== profile.id) {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  const archive = keepSchema.safeParse(body);
  const result = archive.success
    ? await archiveVersion(profile, archive.data.archive, archive.data.values)
    : await saveSession(profile, body as SessionPayload);
  if ("ok" in result) revalidatePath("/", "layout");
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
