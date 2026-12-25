import { getSessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canViewStudentPhoto } from "@/lib/school-cards";

/** A student's identity photo, for those who may see their school card. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  if (!(await canViewStudentPhoto(profile, id))) {
    return new Response(null, { status: 403 });
  }
  const photo = await prisma.studentPhoto.findUnique({
    where: { studentId: id },
    select: { data: true },
  });
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.data, {
    headers: {
      "Content-Type": "image/jpeg",
      // A shared computer must not keep pupils' photos.
      "Cache-Control": "private, no-store",
    },
  });
}
