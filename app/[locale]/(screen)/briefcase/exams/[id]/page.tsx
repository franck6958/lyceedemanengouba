import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ExamEditor } from "@/components/briefcase/exam-editor";
import { requireRole } from "@/lib/auth/session";
import { getExam } from "@/lib/briefcase/exam-queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** One exam: paper, correction, marking scheme, and who has read it. */
export default async function ExamPage({
  params,
}: PageProps<"/[locale]/briefcase/exams/[id]">) {
  const profile = await requireRole("enseignant");
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const exam = ownsBriefcase(profile)
    ? await getExam(profile.staffId, id, locale)
    : null;
  if (!exam) notFound();
  return <ExamEditor exam={exam} />;
}
