"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { getSessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** The browser sends about 50 KB; anything much larger did not come from it. */
const MAX_BYTES = 400_000;

function isJpeg(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export async function savePhoto(formData: FormData) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size > MAX_BYTES) {
    return { error: "invalid" as const };
  }
  const data = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(data)) return { error: "invalid" as const };

  await prisma.userPhoto.upsert({
    where: { userId: profile.id },
    create: { userId: profile.id, data },
    update: { data },
  });
  await logAudit(profile, "update", "user_photo", profile.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function removePhoto() {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };

  await prisma.userPhoto.deleteMany({ where: { userId: profile.id } });
  await logAudit(profile, "delete", "user_photo", profile.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}
