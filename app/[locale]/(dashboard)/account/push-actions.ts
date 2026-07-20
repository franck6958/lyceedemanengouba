"use server";

import { prisma } from "@/lib/prisma";
import { getSessionProfile } from "@/lib/auth/session";

export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return { error: "invalid" as const };
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: {
      userId: profile.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
    update: {
      userId: profile.id,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
  });
  return { success: true as const };
}

export async function removePushSubscription(endpoint: string) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };
  await prisma.pushSubscription.deleteMany({
    where: { endpoint, userId: profile.id },
  });
  return { success: true as const };
}
