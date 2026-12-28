"use server";

import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { bursarSignupOpen } from "@/lib/auth/bursar-signup";
import { readGoogleProfile } from "@/lib/auth/google-signup";
import { alertNewRequest } from "@/lib/auth/request-alert";
import { requestSource } from "@/lib/auth/keyed-hash";
import { passesTurnstile } from "@/lib/auth/turnstile";
import { prisma } from "@/lib/prisma";
import {
  accountRequestSchema,
  googleRequestSchema,
  type AccountRequestValues,
} from "@/lib/validation/account-request";

// Generous enough for a school's shared connection.
const MAX_REQUESTS_PER_HOUR = 10;

/**
 * Public sign-up. It creates no account: the school accepts or refuses the
 * request in Settings → Users & Roles. The answer is the same whether or not
 * the e-mail or the pupil is known, so that nobody can probe the database.
 */
export async function requestAccount(
  values: AccountRequestValues,
  captcha: string,
  withGoogle: boolean
) {
  const google = withGoogle ? await readGoogleProfile() : null;
  if (withGoogle && !google) return { error: "google_expired" as const };
  const parsed = (google ? googleRequestSchema : accountRequestSchema).safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };
  const data = parsed.data;
  if (data.website) return { success: true as const };
  if (!(await passesTurnstile(captcha, "signup"))) return { error: "captcha" as const };
  // The page may have been open since before the bursar's account.
  if (data.role === "intendant" && !(await bursarSignupOpen())) {
    return { error: "bursar_exists" as const };
  }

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

  // With Google, a password nobody knows: one can be chosen later through
  // "forgotten password".
  const passwordHash = await bcrypt.hash(
    google ? randomBytes(32).toString("base64url") : data.password,
    12
  );
  const email = google?.email ?? data.email.toLowerCase();
  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (!existing) {
    // skipDuplicates: a second request for the same address must not replace
    // the password of the first one.
    const { count } = await prisma.accountRequest.createMany({
      data: [
        {
          establishmentId: establishment.id,
          role: data.role,
          firstName: data.first_name,
          lastName: data.last_name,
          email,
          phone: data.phone,
          passwordHash,
          googleId: google?.googleId,
          subject: data.role === "enseignant" ? data.subject : null,
          relationship: data.role === "parent" ? data.relationship : null,
          children: data.role === "parent" ? data.children : [],
          locale,
          sourceHash,
        },
      ],
      skipDuplicates: true,
    });
    if (count > 0) {
      after(() =>
        alertNewRequest({
          establishmentId: establishment.id,
          role: data.role,
          firstName: data.first_name,
          lastName: data.last_name,
          email,
          phone: data.phone,
        })
      );
    }
  }
  // The Google cookie is left to expire: deleting it here would refresh the
  // page and lose the confirmation. A second request is skipped anyway.
  return { success: true as const };
}
