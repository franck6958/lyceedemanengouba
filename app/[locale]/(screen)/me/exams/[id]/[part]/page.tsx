import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CourseReader } from "@/components/briefcase/course-reader";
import { requireRole } from "@/lib/auth/session";
import { getSentExamFor } from "@/lib/briefcase/exam-queries";
import { getPortalStudents } from "@/lib/portal";

/** The paper, or the correction followed by the marking scheme. */
export default async function FamilyExamReaderPage({
  params,
  searchParams,
}: PageProps<"/[locale]/me/exams/[id]/[part]">) {
  const profile = await requireRole("parent");
  const [{ id, part }, { child }, t, locale, children] = await Promise.all([
    params,
    searchParams,
    getTranslations("exams"),
    getLocale(),
    getPortalStudents(profile),
  ]);
  if (part !== "paper" && part !== "correction") notFound();
  const found = await getSentExamFor(profile, children, child, id, locale);
  const pages = found?.exam[part] ?? [];
  if (!found || pages.length === 0) notFound();
  const { exam, studentId } = found;
  return (
    <CourseReader
      title={part === "paper" ? t("thePaper") : t("theCorrection")}
      detail={`${exam.subject} · ${exam.title}`}
      pages={pages}
      file={null}
      start={1}
      back={`/me/exams/${exam.id}?child=${studentId}`}
    />
  );
}
