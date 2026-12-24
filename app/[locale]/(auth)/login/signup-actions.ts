"use server";

import { createHmac } from "crypto";
import bcrypt from "bcryptjs";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  accountRequestSchema,
  type AccountRequestValues,
} from "@/lib/validation/account-request";

// Generous enough for a school's shared connection.
const MAX_REQUESTS_PER_HOUR = 10;

async function requestSource(): Promise<string | null> {
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  const secret = process.env.AUTH_SECRET;
  if (!address || !secret) return null;
  return createHmac("sha256", secret).update(address).digest("base64url");
}

/**
 * Public sign-up. It creates no account: the school accepts or refuses the
 * request in Settings → Users & Roles. The answer is the same whether or not
 * the e-mail or the pupil is known, so that nobody can probe the database.
 */
export async function requestAccount(values: AccountRequestValues) {
  const parsed = accountRequestSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const data = parsed.data;
  if (data.website) return { success: true as const };

  const [establishment, sourceHash, locale] = await Promise.all([
    prisma.establishment.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
    requestSource(),
    getLocale(),
  ]);
  if (!establishment) return { error: "unavailable" as const };

  if (sourceHash) {
    const recent = await prisma.accountRequest.count({
      where: { sourceHash, createdAt: { gt: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= MAX_REQUESTS_PER_HOUR) return { error: "too_many" as const };
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const email = data.email.toLowerCase();
  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (!existing) {
    // skipDuplicates: a second request for the same address must not replace
    // the password of the first one.
    await prisma.accountRequest.createMany({
      data: [
        {
          establishmentId: establishment.id,
          role: data.role,
          firstName: data.first_name,
          lastName: data.last_name,
          email,
          phone: data.phone,
          passwordHash,
          subject: data.role === "enseignant" ? data.subject : null,
          relationship: data.role === "parent" ? data.relationship : null,
          children: data.role === "parent" ? data.children : [],
          locale,
          sourceHash,
        },
      ],
      skipDuplicates: true,
    });
  }
  return { success: true as const };
}
