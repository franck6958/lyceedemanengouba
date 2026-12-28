import { getSessionProfile } from "@/lib/auth/session";
import { getClassPlan } from "@/lib/briefcase/classes";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { toLocale } from "@/i18n/routing";

/** What a teacher's device keeps to give the next lessons without network. */
export async function GET(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (!ownsBriefcase(profile)) return new Response(null, { status: 403 });
  const locale = toLocale(new URL(request.url).searchParams.get("locale"));
  return Response.json(await getClassPlan(profile, locale), {
    headers: { "Cache-Control": "no-store" },
  });
}
