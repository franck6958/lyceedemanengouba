"use server";

import { prisma } from "@/lib/prisma";
import { getSessionProfile } from "@/lib/auth/session";
import { pushSubscriptionSchema } from "@/lib/validation/push";

export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}) {
  const profile = await getSessionProfile();
  if (!profile) return { error: "unauthenticated" as const };
  const parsed = pushSubscriptionSchema.safeParse(sub);
  if (!parsed.success) return { error: "invalid" as const };
  const { endpoint, keys } = parsed.data;

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: {
      userId: profile.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
    update: {
      userId: profile.id,
      p256dh: keys.p256dh,
      auth: keys.auth,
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
