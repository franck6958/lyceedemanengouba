import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";

/**
 * Address of the user's photo, or null without one. It changes with every new
 * photo, so browsers can keep the image. Cached for the request: the layout and
 * the profile page both need it.
 */
export const getPhotoUrl = cache(async (userId: string) => {
  const photo = await prisma.userPhoto.findUnique({
    where: { userId },
    select: { updatedAt: true },
  });
  return photo && `/api/profile-photo?v=${photo.updatedAt.getTime()}`;
});
