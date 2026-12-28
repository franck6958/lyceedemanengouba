import { getLocale } from "next-intl/server";
import { ExamsHome } from "@/components/briefcase/exams-home";
import { redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getExams } from "@/lib/briefcase/exam-queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** The teacher's exams: hidden, to send, sent. */
export default async function ExamsPage() {
  const profile = await requireRole("enseignant");
  const locale = await getLocale();
  if (!ownsBriefcase(profile)) return redirect({ href: "/briefcase", locale });
  return <ExamsHome exams={await getExams(profile.staffId, locale)} />;
}
