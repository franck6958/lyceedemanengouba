import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { CourseReader } from "@/components/briefcase/course-reader";
import { requireRole } from "@/lib/auth/session";
import { getReadingCourse } from "@/lib/briefcase/queries";

/** A course a teacher shares with the class. */
export default async function SharedCoursePage({
  params,
  searchParams,
}: PageProps<"/[locale]/me/courses/[id]">) {
  const profile = await requireRole("eleve", "parent");
  const [{ id }, { child }, locale] = await Promise.all([
    params,
    searchParams,
    getLocale(),
  ]);
  const course = await getReadingCourse(profile, id, locale);
  if (!course) notFound();
  return (
    <CourseReader
      title={course.title}
      detail={[course.subject, course.teacher].filter(Boolean).join(" · ")}
      pages={course.pages}
      file={
        course.fileName
          ? { href: `/api/briefcase/courses/${course.id}/file`, name: course.fileName }
          : null
      }
      start={1}
      back={
        typeof child === "string"
          ? `/me/courses?child=${encodeURIComponent(child)}`
          : "/me/courses"
      }
    />
  );
}
