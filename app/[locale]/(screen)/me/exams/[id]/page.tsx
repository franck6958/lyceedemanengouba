import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { BadgeCheck, ChevronRight, ClipboardCheck, FileText, TrendingUp } from "lucide-react";
import { Evolution } from "@/components/briefcase/evolution";
import { NoteReading } from "@/components/briefcase/note-reading";
import { ScreenFrame } from "@/components/briefcase/ui";
import { WriteTeacher } from "@/components/briefcase/write-teacher";
import { Link, redirect } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getSentExamFor } from "@/lib/briefcase/exam-queries";
import { getPortalStudents } from "@/lib/portal";
import { cn } from "@/lib/utils";

/** One evaluation of a child: the grade, the progress, the paper. */
export default async function FamilyExamPage({
  params,
  searchParams,
}: PageProps<"/[locale]/me/exams/[id]">) {
  const profile = await requireRole("parent");
  const [{ id }, { child }, t, tBriefcase, format, locale, children] = await Promise.all([
    params,
    searchParams,
    getTranslations("exams"),
    getTranslations("briefcase"),
    getFormatter(),
    getLocale(),
    getPortalStudents(profile),
  ]);
  const found = await getSentExamFor(profile, children, child, id, locale);
  // Taken back since the message: the list says what there is.
  if (!found) return redirect({ href: "/me/exams", locale });
  const { exam, studentId } = found;
  const { result } = exam;
  const student = children.find((c) => c.id === studentId)!;
  const query = `?child=${studentId}`;
  const score = (n: number) => format.number(n, { maximumFractionDigits: 2 });
  const [before, last] = result?.points.slice(-2) ?? [];
  const Mark = last && last.score > before.score ? TrendingUp : ClipboardCheck;
  const documents = [
    {
      part: "paper",
      icon: FileText,
      chip: "chip-lavender",
      title: t("seePaper"),
      text: tBriefcase("pages", { count: exam.paper.length }),
      count: exam.paper.length,
    },
    {
      part: "correction",
      icon: BadgeCheck,
      chip: "chip-mint",
      title: t("seeCorrection"),
      text: exam.marking
        ? t("withMarking", { count: exam.correction.length })
        : tBriefcase("pages", { count: exam.correction.length }),
      count: exam.correction.length,
    },
  ].filter((d) => d.count > 0);

  return (
    <ScreenFrame
      title={t("ofChild", { name: student.firstName })}
      back={`/me/exams${query}`}
      footer={
        exam.teacher.userId && (
          <WriteTeacher
            teacher={{ userId: exam.teacher.userId, name: exam.teacher.name }}
            subject={`${exam.subject} · ${exam.title} · ${student.lastName} ${student.firstName}`}
          />
        )
      }
    >
      <NoteReading examId={exam.id} studentId={studentId} />
      <section className="flex items-center justify-between gap-4 rounded-2xl bg-[#3b2a85] p-5 text-white shadow-md">
        <div className="min-w-0">
          <p className="font-medium wrap-anywhere">
            {exam.subject} · {exam.title}
          </p>
          {result?.score != null ? (
            <p className="mt-1 text-4xl font-bold tabular-nums">
              {score(result.score)}
              <span className="text-lg"> / 20</span>
            </p>
          ) : (
            result && <p className="mt-1 text-lg font-bold">{t("noGrade")}</p>
          )}
          <p className="mt-1 text-white/85">
            {result?.average != null
              ? t("classAverage", { value: score(result.average) })
              : exam.teacher.name}
          </p>
        </div>
        {result?.score != null && (
          <Mark aria-hidden className="size-10 shrink-0 text-[#6ff0cf]" />
        )}
      </section>

      {result && <Evolution points={result.points} />}

      {documents.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {documents.map(({ part, icon: Icon, chip, title, text }) => (
            <li key={part}>
              <Link
                href={`/me/exams/${exam.id}/${part}${query}`}
                className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
              >
                <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl", chip)}>
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{title}</span>
                  <span className="block text-muted-foreground">{text}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {exam.advice && (
        <section className="rounded-2xl border bg-card p-4 shadow-sm">
          <h2 className="font-bold">{t("teacherAdvice")}</h2>
          <p className="mt-1.5 whitespace-pre-line text-muted-foreground wrap-anywhere">
            {exam.advice}
          </p>
        </section>
      )}
    </ScreenFrame>
  );
}
