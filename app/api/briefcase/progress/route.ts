import { getSessionProfile } from "@/lib/auth/session";
import { ownsBriefcase, saveProgress } from "@/lib/briefcase/service";
import { progressSchema } from "@/lib/validation/briefcase";

/** The page a teacher reached. A plain request: it still leaves when the page
 *  is being closed, which an action does not. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (!ownsBriefcase(profile)) return new Response(null, { status: 403 });
  const body = progressSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const saved = await saveProgress(profile, body.data);
  return new Response(null, { status: saved ? 204 : 404 });
}
