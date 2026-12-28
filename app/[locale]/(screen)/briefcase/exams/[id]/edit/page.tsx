import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ExamForm } from "@/components/briefcase/exam-form";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getExam, getExamOptions } from "@/lib/briefcase/exam-queries";
import { ownsBriefcase } from "@/lib/briefcase/service";

/** Changes the class, the evaluation, the title or the day of an exam. */
export default async function EditExamPage({
  params,
}: PageProps<"/[locale]/briefcase/exams/[id]/edit">) {
  const profile = await requireRole("enseignant");
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const exam = ownsBriefcase(profile)
    ? await getExam(profile.staffId, id, locale)
    : null;
  if (!exam) notFound();
  const options = await getExamOptions(profile.staffId!, locale);
  const { classId, subjectId, sequenceId } = exam.values;
  // A class that is no longer theirs still shows on an exam already sent.
  if (!options.some((o) => o.classId === classId && o.subjectId === subjectId)) {
    options.push({
      classId,
      subjectId,
      className: exam.className,
      subject: exam.subject,
      sequences: sequenceId ? [{ id: sequenceId, name: exam.title }] : [],
    });
  }
  return (
    <ExamForm
      id={id}
      options={options}
      initial={exam.values}
      today={schoolToday()}
      sent={exam.state === "sent"}
    />
  );
}
