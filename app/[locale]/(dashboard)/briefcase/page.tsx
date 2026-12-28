import { getLocale, getTranslations } from "next-intl/server";
import { UserX } from "lucide-react";
import { BriefcaseHome } from "@/components/briefcase/home";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { getCourses, getNextLessons } from "@/lib/briefcase/queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** The teacher's courses, and those of the next lessons first. */
export default async function BriefcasePage() {
  const profile = await requireRole("enseignant");
  const [t, locale] = await Promise.all([
    getTranslations("briefcase"),
    getLocale(),
  ]);
  if (!ownsBriefcase(profile)) {
    return (
      <EmptyState icon={UserX} title={t("noStaffTitle")} text={t("noStaff")} />
    );
  }
  const courses = await getCourses(profile.staffId, locale);
  const next = await getNextLessons(profile, locale, courses);
  return <BriefcaseHome user={profile.id} courses={courses} next={next} />;
}
