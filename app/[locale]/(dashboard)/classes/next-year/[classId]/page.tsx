import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link, redirect } from "@/i18n/navigation";
import { REGISTRAR_ROLES, requireRole } from "@/lib/auth/session";
import { computeYearReports } from "@/lib/grades";
import { isLastLevel, nextClass, sameClass } from "@/lib/next-class";
import { findYearPair, IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { isYearDecision } from "@/lib/report-card-fields";
import { OutcomeForm, type OutcomeRow } from "./outcome-form";

/** Passing mark, on 20. */
const PASS = 10;

export default async function ClassOutcomesPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const profile = await requireRole(...REGISTRAR_ROLES);
  const { establishmentId } = profile;
  const { classId } = await params;
  const [t, locale, klass] = await Promise.all([
    getTranslations("nextYear"),
    getLocale(),
    prisma.class.findFirst({
      where: { id: classId, establishmentId },
      select: {
        id: true,
        name: true,
        level: true,
        sectionId: true,
        schoolYearId: true,
      },
    }),
  ]);
  if (!klass) notFound();
  const pair = await findYearPair(establishmentId, klass.schoolYearId);
  if (!pair?.to || pair.from.id !== klass.schoolYearId) {
    redirect({ href: "/classes/next-year", locale });
  }
  const { from, to } = pair as { from: { id: string }; to: { id: string; label: string } };

  const [enrollments, targets, lastTerm] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      select: {
        id: true,
        outcome: true,
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            matricule: true,
            enrollments: {
              where: {
                schoolYearId: to.id,
                status: { in: ["active", "repeating"] },
              },
              select: { classId: true },
            },
          },
        },
      },
      orderBy: [
        { student: { lastName: "asc" } },
        { student: { firstName: "asc" } },
      ],
    }),
    prisma.class.findMany({
      where: { schoolYearId: to.id, sectionId: klass.sectionId },
      select: {
        id: true,
        name: true,
        level: true,
        capacity: true,
        _count: { select: { enrollments: { where: IN_CLASS } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.term.findFirst({
      where: { schoolYearId: klass.schoolYearId, sectionId: klass.sectionId },
      orderBy: { order: "desc" },
      select: { id: true },
    }),
  ]);

  const ids = enrollments.map((e) => e.student.id);
  const [reports, remarks] = await Promise.all([
    computeYearReports(ids, classId),
    lastTerm
      ? prisma.reportCardRemark.findMany({
          where: { termId: lastTerm.id, studentId: { in: ids } },
          select: { studentId: true, decision: true },
        })
      : [],
  ]);
  const decisionOf = new Map(remarks.map((r) => [r.studentId, r.decision]));

  const rows = enrollments.map(({ id, outcome, student }): OutcomeRow => {
    const average = reports.get(student.id)?.average ?? null;
    const decision = decisionOf.get(student.id);
    const council = isYearDecision(decision) ? decision : null;
    const suggested = council
      ? ({ promoted: "promoted", repeats: "repeating", excluded: "leaving" } as const)[council]
      : average === null
        ? null
        : average >= PASS
          ? "promoted"
          : "repeating";
    return {
      enrollmentId: id,
      name: `${student.lastName} ${student.firstName}`,
      matricule: student.matricule,
      average,
      council,
      saved: outcome,
      suggested,
      nextClassId: student.enrollments[0]?.classId ?? null,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={
            pair!.isPast ? `/classes/next-year?from=${from.id}` : "/classes/next-year"
          }
          className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-brand-ink hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t("backToYear")}
        </Link>
        <section className="rounded-2xl border bg-grad-soft p-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {klass.name}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("classSubtitle", { year: to.label })}
          </p>
        </section>
      </div>

      <OutcomeForm
        // The saved state is the starting point again after each save.
        key={rows.map((r) => `${r.saved}${r.nextClassId}`).join()}
        classId={classId}
        rows={rows}
        isLastLevel={isLastLevel(klass)}
        promotedTo={nextClass(klass, targets)}
        repeatingIn={sameClass(klass, targets)}
        targets={targets.map((c) => ({
          id: c.id,
          name: c.name,
          enrolled: c._count.enrollments,
          capacity: c.capacity,
        }))}
      />
    </div>
  );
}
