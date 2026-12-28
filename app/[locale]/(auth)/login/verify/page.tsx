import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { readSecondStep } from "@/lib/auth/second-factor";
import { AuthShell } from "../auth-shell";
import { VerifyPanel } from "../second-step";

/** Second step of someone who has just come back from Google. */
export default async function VerifyPage() {
  if (!(await readSecondStep())) {
    return redirect({ href: "/login", locale: await getLocale() });
  }
  return (
    <AuthShell>
      <VerifyPanel />
    </AuthShell>
  );
}
