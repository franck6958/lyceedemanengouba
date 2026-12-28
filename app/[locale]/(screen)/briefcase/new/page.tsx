import { getLocale } from "next-intl/server";
import { ImportWizard } from "@/components/briefcase/import-wizard";
import { redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getFilingOptions } from "@/lib/briefcase/queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** Adds a course: photos of a notebook, PDF, pictures, Word or PowerPoint. */
export default async function NewCoursePage() {
  const profile = await requireRole("enseignant");
  const locale = await getLocale();
  if (!ownsBriefcase(profile)) return redirect({ href: "/briefcase", locale });
  return (
    <ImportWizard
      user={profile.id}
      options={await getFilingOptions(profile.staffId, locale)}
    />
  );
}
