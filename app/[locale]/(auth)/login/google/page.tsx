import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { authFeatures } from "@/lib/auth/features";
import { readGoogleProfile } from "@/lib/auth/google-signup";
import { getPublicContact } from "@/lib/public-contact";
import { AuthCard } from "../auth-card";

/** Sign-up of someone who has just come back from Google. */
export default async function GoogleSignUpPage() {
  const [profile, contact, locale] = await Promise.all([
    readGoogleProfile(),
    getPublicContact(),
    getLocale(),
  ]);
  if (!profile) return redirect({ href: "/login/signup", locale });
  const { email, firstName, lastName } = profile;
  return (
    <AuthCard
      key="google"
      initialMode="signup"
      phone={contact.phones[0]}
      features={authFeatures()}
      google={{ email, firstName, lastName }}
    />
  );
}
