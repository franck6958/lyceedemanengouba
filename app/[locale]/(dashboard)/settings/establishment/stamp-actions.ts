"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { routing, toLocale } from "@/i18n/routing";
import { logAudit } from "@/lib/audit";
import { ADMIN_ROLES, requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canReceiveSeal } from "@/lib/seal-rules";
import { readStamp } from "@/lib/signatures";
import { deliver, writeToUsers } from "@/lib/teacher-attendance/outbox";
import { nameSelect, userDisplayName } from "@/lib/user-name";

/** Saves the principal's signature or the school's seal. */
export async function saveStamp(formData: FormData) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const stamp = await readStamp(formData);
  if (!stamp) return { error: "invalid" as const };

  const { kind, data } = stamp;
  const { establishmentId } = profile;
  await prisma.schoolStamp.upsert({
    where: { establishmentId_kind: { establishmentId, kind } },
    create: { establishmentId, kind, data },
    update: { data },
  });
  await logAudit(profile, "update", "school_stamp", establishmentId, { kind });
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Gives the use of the seal to an account, or takes it back, and tells its
 *  owner. */
export async function setSealGrants(
  changes: { userId: string; granted: boolean }[]
) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  if (!Array.isArray(changes) || changes.length > 1000) {
    return { error: "invalid" as const };
  }
  const wanted = new Map(changes.map((c) => [String(c.userId), c.granted === true]));
  const users = (
    await prisma.user.findMany({
      where: { id: { in: [...wanted.keys()] }, establishmentId: profile.establishmentId },
      select: {
        id: true,
        role: true,
        preferredLocale: true,
        disabledAt: true,
        ...nameSelect,
      },
    })
  ).filter((u) => canReceiveSeal(u.role) && !(wanted.get(u.id) && u.disabledAt));

  const texts = new Map(
    await Promise.all(
      routing.locales.map(
        async (locale) =>
          [locale, await getTranslations({ locale, namespace: "signatures" })] as const
      )
    )
  );
  const now = new Date();
  const { changed, messages } = await prisma.$transaction(async (tx) => {
    const changed: typeof users = [];
    for (const user of users) {
      const { count } = wanted.get(user.id)
        ? await tx.sealGrant.createMany({
            data: { userId: user.id, grantedById: profile.id },
            skipDuplicates: true,
          })
        : await tx.sealGrant.deleteMany({ where: { userId: user.id } });
      if (count > 0) changed.push(user);
    }
    const messages: string[] = [];
    for (const granted of [true, false]) {
      messages.push(
        ...(await writeToUsers(tx, {
          establishmentId: profile.establishmentId,
          event: "seal_update",
          users: changed.filter((u) => wanted.get(u.id) === granted),
          href: "/account#signature",
          text: (locale) => {
            const t = texts.get(toLocale(locale))!;
            return {
              subject: t(granted ? "grantedTitle" : "withdrawnTitle"),
              body: t(granted ? "grantedBody" : "withdrawnBody"),
            };
          },
          now,
        }))
      );
    }
    return { changed, messages };
  });
  for (const user of changed) {
    await logAudit(
      profile,
      wanted.get(user.id) ? "grant_seal" : "withdraw_seal",
      "user",
      user.id,
      { name: userDisplayName(user) }
    );
  }
  after(() => deliver(messages));
  revalidatePath("/", "layout");
  return { success: true as const };
}
