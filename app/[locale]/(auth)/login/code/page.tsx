import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { authFeatures } from "@/lib/auth/features";
import { toLocale } from "@/i18n/routing";
import { AuthShell } from "../auth-shell";
import { CodePanel } from "../code-panel";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: toLocale(locale),
    namespace: "auth.code",
  });
  return { title: t("title") };
}

/** Opened by the QR code of a coupon. */
export default async function AccessCodePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AuthShell wide>
      <CodePanel turnstileKey={authFeatures().turnstileKey} />
    </AuthShell>
  );
}
