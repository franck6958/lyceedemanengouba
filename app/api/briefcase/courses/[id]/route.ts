import { getSessionProfile } from "@/lib/auth/session";
import { getReadingCourse } from "@/lib/briefcase/queries";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { toLocale } from "@/i18n/routing";

/** A course as a teacher's device keeps it, to read it without network. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (!ownsBriefcase(profile)) return new Response(null, { status: 403 });
  const { id } = await params;
  const locale = toLocale(new URL(request.url).searchParams.get("locale"));
  const course = await getReadingCourse(profile, id, locale);
  if (!course) return new Response(null, { status: 404 });
  return Response.json(
    { userId: profile.id, course },
    { headers: { "Cache-Control": "no-store" } }
  );
}
