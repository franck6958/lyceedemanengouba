"use server";

import { getLocale } from "next-intl/server";
import { signIn } from "@/auth";
import { openParentAccount, openPupilAccount } from "@/lib/access-codes";
import { passesTurnstile, serverPass } from "@/lib/auth/turnstile";
import {
  parentAccessSchema,
  pupilAccessSchema,
  type ParentAccessValues,
  type PupilAccessValues,
} from "@/lib/validation/access-code";

/** Opens an account with the code of a coupon, then signs in to it. */
async function enter(
  opened: { signInName: string } | { error: string },
  password: string,
  locale: string
) {
  if ("error" in opened) return { error: opened.error };
  await signIn("credentials", {
    email: opened.signInName,
    password,
    captcha: serverPass(),
    redirectTo: `/${locale}/dashboard`,
  });
}

export async function openAsPupil(values: PupilAccessValues, captcha: string) {
  const parsed = pupilAccessSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" };
  if (!(await passesTurnstile(captcha, "signup"))) return { error: "captcha" };
  const locale = await getLocale();
  return enter(
    await openPupilAccount(parsed.data, locale),
    parsed.data.password,
    locale
  );
}

export async function openAsParent(values: ParentAccessValues, captcha: string) {
  const parsed = parentAccessSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" };
  if (!(await passesTurnstile(captcha, "signup"))) return { error: "captcha" };
  const locale = await getLocale();
  return enter(
    await openParentAccount(parsed.data, locale),
    parsed.data.password,
    locale
  );
}
