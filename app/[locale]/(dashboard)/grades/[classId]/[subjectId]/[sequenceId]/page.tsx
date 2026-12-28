import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { GradeEntryGrid } from "./grade-entry-grid";
import { GradeEntryHelp } from "./grade-entry-help";
import { localName, periodName } from "@/lib/names";

// Corrections to validated grades write to the parents after the answer.
export const maxDuration = 60;

export default async function GradeEntryPage({
  params,
}: {
  params: Promise<{ classId: string; subjectId: string; sequenceId: string }>;
}) {
  const { classId, subjectId, sequenceId } = await params;
  const profile = await requireRole("super_admin", "direction", "enseignant");

  const [t, locale, klass, subject, sequence] = await Promise.all([
    getTranslations("gradeEntry"),
    getLocale(),
    prisma.class.findFirst({
      where: { id: classId, establishmentId: profile.establishmentId },
    }),
    prisma.subject.findFirst({
      where: { id: subjectId, establishmentId: profile.establishmentId },
    }),
    prisma.sequence.findUnique({
      where: { id: sequenceId },
      include: { term: true },
    }),
  ]);

  if (!klass || !subject || !sequence) notFound();

  if (profile.role === "enseignant") {
    const assignment = await prisma.staffAssignment.findFirst({
      where: { staffId: profile.staffId ?? "", classId, subjectId },
    });
    if (!assignment) notFound();
  }

  const [enrollments, grades] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      include: { student: true },
      orderBy: [
        { student: { lastName: "asc" } },
        { student: { firstName: "asc" } },
      ],
    }),
    prisma.grade.findMany({ where: { classId, subjectId, sequenceId } }),
  ]);

  const scoreByStudent = new Map(
    grades.map((g) => [g.studentId, Number(g.score)])
  );

  const scope = { class: classId, sequence: sequenceId };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-5 sm:p-6">
        <Link
          href={`/grades?${new URLSearchParams(scope)}`}
          className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t("back")}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight wrap-break-word sm:text-3xl">
          {localName(subject, locale)}
        </h1>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              klass.name,
              periodName(sequence.term.name, locale),
              periodName(sequence.name, locale),
            ].map((text) => (
              <Badge key={text} variant="outline" className="bg-card px-3 py-1">
                {text}
              </Badge>
            ))}
          </div>
          <GradeEntryHelp />
        </div>
      </section>
      <GradeEntryGrid
        classId={classId}
        subjectId={subjectId}
        sequenceId={sequenceId}
        students={enrollments.map((e) => ({
          id: e.student.id,
          name: `${e.student.lastName} ${e.student.firstName}`,
          matricule: e.student.matricule,
          score: scoreByStudent.get(e.student.id) ?? null,
        }))}
      />
    </div>
  );
}
