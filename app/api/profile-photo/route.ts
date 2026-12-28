import {
  getSessionProfile,
  INTERNAL_ROLES,
  outsideSchool,
  type SessionProfile,
} from "@/lib/auth/session";
import { keptFile } from "@/lib/etag";
import { contactFilter } from "@/lib/messaging";
import { prisma } from "@/lib/prisma";

/** People who may write to each other, or already share a conversation. */
async function canSeePhoto(profile: SessionProfile, userId: string) {
  if (userId === profile.id) return true;
  if (outsideSchool(profile)) return false;
  const isTeacher = profile.role === "enseignant";
  const isStaff = INTERNAL_ROLES.includes(profile.role) && !isTeacher;
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      establishmentId: profile.establishmentId,
      ...(isStaff
        ? {}
        : {
            OR: [
              isTeacher
                ? contactFilter(profile)
                : { role: { in: INTERNAL_ROLES } },
              {
                threadParticipations: {
                  some: {
                    thread: { participants: { some: { userId: profile.id } } },
                  },
                },
              },
            ],
          }),
    },
    select: { id: true },
  });
  return !!user;
}

/** The signed-in user's photo, or the one of the contact given by `user`. */
export async function GET(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  const userId = new URL(request.url).searchParams.get("user") ?? profile.id;
  if (!(await canSeePhoto(profile, userId))) {
    return new Response(null, { status: outsideSchool(profile) ? 403 : 404 });
  }
  const photo = await prisma.userPhoto.findUnique({
    where: { userId },
    select: { data: true, updatedAt: true },
  });
  if (!photo) return new Response(null, { status: 404 });
  const { headers, unchanged } = keptFile(
    request,
    `${userId}-${photo.updatedAt.getTime()}`
  );
  if (unchanged) return unchanged;
  return new Response(photo.data, {
    headers: { "Content-Type": "image/jpeg", ...headers },
  });
}
