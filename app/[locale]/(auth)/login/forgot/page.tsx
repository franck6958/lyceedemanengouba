import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { authFeatures } from "@/lib/auth/features";
import { getPublicContact } from "@/lib/public-contact";
import { AuthShell } from "../auth-shell";
import { ForgotPanel } from "../forgot-panel";
import { toLocale } from "@/i18n/routing";

// Picks up a change of the school's phone number.
export const revalidate = 300;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: toLocale(locale),
    namespace: "auth.forgot",
  });
  return { title: t("title") };
}

export default async function ForgotPasswordPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const features = authFeatures();
  if (!features.reset) return redirect({ href: "/login", locale });
  const contact = await getPublicContact();
  return (
    <AuthShell>
      <ForgotPanel
        phone={contact.phones[0]}
        turnstileKey={features.turnstileKey}
      />
    </AuthShell>
  );
}
