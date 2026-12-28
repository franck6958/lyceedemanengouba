import { COUNCIL_ROLES, getSessionProfile, outsideSchool } from "@/lib/auth/session";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";

/** The certificate sent by a parent. It may be medical: only the parents and
 *  those who answer it may open it. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (outsideSchool(profile)) return new Response(null, { status: 403 });
  const excuse = await prisma.absenceExcuse.findFirst({
    where: { id, student: { establishmentId: profile.establishmentId } },
    select: { studentId: true, photo: true },
  });
  if (!excuse?.photo) return new Response(null, { status: 404 });
  const allowed =
    COUNCIL_ROLES.includes(profile.role) ||
    (profile.role === "parent" &&
      (await canPortalViewStudent(profile, excuse.studentId)));
  if (!allowed) return new Response(null, { status: 403 });
  return new Response(excuse.photo, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
}
