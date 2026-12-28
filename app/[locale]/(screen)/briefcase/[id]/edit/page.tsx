import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { EditCourse } from "@/components/briefcase/edit-course";
import { requireRole } from "@/lib/auth/session";
import { getCourseForEditing } from "@/lib/briefcase/queries";

export default async function EditCoursePage({
  params,
}: PageProps<"/[locale]/briefcase/[id]/edit">) {
  const profile = await requireRole("enseignant");
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const course = await getCourseForEditing(profile.staffId ?? "", id, locale);
  if (!course) notFound();
  return <EditCourse id={id} initial={course.values} options={course.options} />;
}
