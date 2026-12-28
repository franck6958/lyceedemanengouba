import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { TeacherReader } from "@/components/briefcase/teacher-reader";
import { requireRole } from "@/lib/auth/session";
import { getReadingCourse } from "@/lib/briefcase/queries";

export default async function ReadCoursePage({
  params,
  searchParams,
}: PageProps<"/[locale]/briefcase/[id]">) {
  const profile = await requireRole("enseignant");
  const [{ id }, query, locale] = await Promise.all([
    params,
    searchParams,
    getLocale(),
  ]);
  const course = await getReadingCourse(profile, id, locale);
  if (!course) notFound();
  return (
    <TeacherReader
      user={profile.id}
      course={course}
      classId={typeof query.class === "string" ? query.class : null}
    />
  );
}
