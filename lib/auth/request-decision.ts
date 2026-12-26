import "server-only";
import { getTranslations } from "next-intl/server";
import { sendAccountMail } from "@/lib/auth/account-mail";
import type { AccountRequest } from "@/lib/generated/prisma/client";
import { getPublicContact } from "@/lib/public-contact";
import { SITE_URL } from "@/lib/school";
import { whatsappLink } from "@/lib/whatsapp";
import { toLocale } from "@/i18n/routing";

export type DecisionNotice = {
  emailed: boolean;
  /** Opens WhatsApp with the same message, ready to be sent by hand. */
  whatsapp: string | null;
};

/**
 * Tells the person who asked for an account what the school decided. Never
 * throws: the decision is already saved. `unmatched` holds the matricules, as
 * typed, of the children that could not be verified. The message doesn't say
 * whether the matricule or the date of birth is wrong: that would help someone
 * guess their way to a pupil.
 */
export async function tellDecision(
  request: Pick<
    AccountRequest,
    "firstName" | "lastName" | "email" | "phone" | "locale" | "googleId"
  >,
  decision: "accepted" | "refused",
  unmatched: string[] = []
): Promise<DecisionNotice> {
  try {
    const locale = toLocale(request.locale);
    const [t, contact] = await Promise.all([
      getTranslations({ locale, namespace: "settings.users.requests.mail" }),
      getPublicContact(),
    ]);
    const name = `${request.firstName} ${request.lastName}`;
    const phone = contact.phones[0];
    const login = `${SITE_URL}/${locale}/login`;
    const url = decision === "accepted" ? login : `${login}/signup`;
    const body =
      decision === "accepted"
        ? t("acceptedBody", {
            name,
            phone,
            url,
            email: request.email,
            method: request.googleId ? "google" : "password",
          })
        : t("refusedBody", {
            name,
            phone,
            url,
            reason: unmatched.length > 0 ? "child" : "other",
            count: unmatched.length,
            matricules: unmatched.join(", "),
          });
    const sent = await sendAccountMail({
      to: request.email,
      subject: t(`${decision}Subject`),
      title: t(`${decision}Title`),
      action: { label: t(`${decision}Action`), url },
      body,
    });
    if (!sent.ok) console.error("Account decision not e-mailed:", sent.error);
    return { emailed: sent.ok, whatsapp: whatsappLink(request.phone, body) };
  } catch (error) {
    console.error("Account decision not announced:", error);
    return { emailed: false, whatsapp: null };
  }
}
