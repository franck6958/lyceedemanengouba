import {
  getSessionProfile,
  INTERNAL_ROLES,
  outsideSchool,
  type SessionProfile,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** People who may write to each other, or already share a conversation. */
async function canSeePhoto(profile: SessionProfile, userId: string) {
  if (userId === profile.id) return true;
  if (outsideSchool(profile)) return false;
  const isStaff = INTERNAL_ROLES.includes(profile.role);
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      establishmentId: profile.establishmentId,
      ...(isStaff
        ? {}
        : {
            OR: [
              { role: { in: INTERNAL_ROLES } },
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
    select: { data: true },
  });
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.data, {
    headers: {
      "Content-Type": "image/jpeg",
      // The address carries the photo's version; private keeps it off the CDN.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
