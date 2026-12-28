import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ExamSending } from "@/components/briefcase/exam-sending";
import { redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getExam } from "@/lib/briefcase/exam-queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** Sends an exam to the parents of its class. */
export default async function SendExamPage({
  params,
}: PageProps<"/[locale]/briefcase/exams/[id]/send">) {
  const profile = await requireRole("enseignant");
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const exam = ownsBriefcase(profile)
    ? await getExam(profile.staffId, id, locale)
    : null;
  if (!exam) notFound();
  if (exam.state === "coming") {
    return redirect({ href: `/briefcase/exams/${id}`, locale });
  }
  return <ExamSending exam={exam} />;
}
