import { getLocale } from "next-intl/server";
import { ExamForm } from "@/components/briefcase/exam-form";
import { redirect } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getExamOptions } from "@/lib/briefcase/exam-queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** Files a new exam; its pages are added right after. */
export default async function NewExamPage() {
  const profile = await requireRole("enseignant");
  const locale = await getLocale();
  if (!ownsBriefcase(profile)) return redirect({ href: "/briefcase", locale });
  return (
    <ExamForm
      id={null}
      options={await getExamOptions(profile.staffId, locale)}
      initial={null}
      today={schoolToday()}
    />
  );
}
