import { getSessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** The signed-in user's own photo. */
export async function GET() {
  const profile = await getSessionProfile();
  if (!profile) return new Response(null, { status: 401 });
  const photo = await prisma.userPhoto.findUnique({
    where: { userId: profile.id },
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
