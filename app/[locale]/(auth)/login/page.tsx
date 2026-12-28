import { setRequestLocale } from "next-intl/server";
import { bursarSignupOpen } from "@/lib/auth/bursar-signup";
import { authFeatures } from "@/lib/auth/features";
import { getPublicContact } from "@/lib/public-contact";
import { AuthCard } from "./auth-card";

// Picks up a change of the school's phone number.
export const revalidate = 300;

export default async function LoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [contact, bursarOpen] = await Promise.all([getPublicContact(), bursarSignupOpen()]);
  return <AuthCard key="signin" initialMode="signin" phone={contact.phones[0]} features={authFeatures()} bursarOpen={bursarOpen} />;
}
