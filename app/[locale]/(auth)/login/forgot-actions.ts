"use server";

import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { sendAccountMail } from "@/lib/auth/account-mail";
import { authFeatures } from "@/lib/auth/features";
import {
  applyNewPassword,
  checkResetCode,
  createResetCode,
} from "@/lib/auth/password-reset";
import { passesTurnstile } from "@/lib/auth/turnstile";
import {
  CODE_MINUTES,
  newPasswordSchema,
  resetCodeSchema,
  resetEmailSchema,
  type NewPasswordValues,
} from "@/lib/validation/password-reset";
import { toLocale } from "@/i18n/routing";

const mailText = (locale: string) =>
  getTranslations({
    locale: toLocale(locale),
    namespace: "auth.forgot.mail",
  });

export async function requestResetCode(email: string, captcha: string) {
  const parsed = resetEmailSchema.safeParse({ email });
  if (!parsed.success) return { error: "invalid" as const };
  if (!authFeatures().reset) return { error: "unavailable" as const };
  if (!(await passesTurnstile(captcha, "reset"))) {
    return { error: "captcha" as const };
  }

  const result = await createResetCode(parsed.data.email);
  if ("error" in result) return result;
  const { id, mail } = result;
  if (mail) {
    // Sent after the answer: the time it takes would give the account away.
    after(async () => {
      const t = await mailText(mail.locale);
      const sent = await sendAccountMail({
        to: mail.to,
        subject: t("codeSubject", { code: mail.code }),
        title: t("codeTitle"),
        code: mail.code,
        body: t("codeBody", { code: mail.code, minutes: CODE_MINUTES }),
      });
      if (!sent.ok) console.error("Reset code not sent:", sent.error);
    });
  }
  return { id };
}

export async function verifyResetCode(id: string, code: string) {
  const parsed = resetCodeSchema.safeParse({ id, code });
  if (!parsed.success) return { error: "expired" as const };
  return checkResetCode(parsed.data.id, parsed.data.code);
}

export async function setNewPassword(token: string, values: NewPasswordValues) {
  const parsed = newPasswordSchema.safeParse(values);
  if (!parsed.success || typeof token !== "string") {
    return { error: "invalid" as const };
  }
  const user = await applyNewPassword(token, parsed.data.password);
  if (!user) return { error: "expired" as const };
  const { email } = user;
  if (!email) return { success: true as const };
  after(async () => {
    const t = await mailText(user.preferredLocale);
    await sendAccountMail({
      to: email,
      subject: t("doneSubject"),
      body: t("doneBody"),
    });
  });
  return { success: true as const };
}
