"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { routing, toLocale } from "@/i18n/routing";
import { logAudit } from "@/lib/audit";
import { ADMIN_ROLES, requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  MAX_PRINCIPAL_STAMPS,
  PRINCIPAL_STAMP_NAME_MAX,
} from "@/lib/principal-stamps";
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

/** Adds one of the principal's other stamps, or changes the picture of one. */
export async function savePrincipalStamp(formData: FormData) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const { establishmentId } = profile;
  const id = formData.get("id");
  const name = String(formData.get("name") ?? "").trim();
  const stamp = await readStamp(formData);
  if (!stamp || (!id && (!name || name.length > PRINCIPAL_STAMP_NAME_MAX))) {
    return { error: "invalid" as const };
  }
  const { data } = stamp;

  if (typeof id === "string" && id) {
    const { count } = await prisma.principalStamp.updateMany({
      where: { id, establishmentId },
      data: { data },
    });
    if (count === 0) return { error: "not_found" as const };
    await logAudit(profile, "update", "principal_stamp", id);
  } else {
    if (
      (await prisma.principalStamp.count({ where: { establishmentId } })) >=
      MAX_PRINCIPAL_STAMPS
    ) {
      return { error: "full" as const };
    }
    const created = await prisma.principalStamp.create({
      data: { establishmentId, name, data },
      select: { id: true },
    });
    await logAudit(profile, "create", "principal_stamp", created.id, { name });
  }
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** The documents one of the principal's other stamps is printed on. */
export async function setPrincipalStampUse(
  id: string,
  use: {
    onReportCards: boolean;
    onCertificates: boolean;
    onHonourRolls: boolean;
    onSchoolCards: boolean;
  }
) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const data = {
    onReportCards: use?.onReportCards === true,
    onCertificates: use?.onCertificates === true,
    onHonourRolls: use?.onHonourRolls === true,
    onSchoolCards: use?.onSchoolCards === true,
  };
  const { count } = await prisma.principalStamp.updateMany({
    where: { id: String(id), establishmentId: profile.establishmentId },
    data,
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "update", "principal_stamp", String(id), data);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function removePrincipalStamp(id: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const { count } = await prisma.principalStamp.deleteMany({
    where: { id: String(id), establishmentId: profile.establishmentId },
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "delete", "principal_stamp", String(id));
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
