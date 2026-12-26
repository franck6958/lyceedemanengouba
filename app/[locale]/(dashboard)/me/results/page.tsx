import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import {
  computeStudentTermReport,
  computeStudentYearReport,
} from "@/lib/grades";
import { periodName } from "@/lib/names";
import { getPublishedTerms } from "@/lib/story";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";
import { HonourLink } from "@/components/honour-link";
import { StoryLink } from "@/components/story-link";
import { AnnualSummary, getResultLabels, TermResults } from "./results-view";
import { TermTabs } from "./term-tabs";

export default async function MyResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, locale] = await Promise.all([
    getTranslations("portal"),
    getLocale(),
  ]);
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const header = (
    <PortalHeader
      title={t("results.title")}
      students={students}
      active={active}
    />
  );

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: active.id },
    orderBy: { enrolledAt: "desc" },
    include: { class: { include: { section: true } }, schoolYear: true },
  });

  if (!enrollment) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <PortalEmpty message={t("noEnrollment")} />
      </div>
    );
  }

  const terms = await prisma.term.findMany({
    where: {
      schoolYearId: enrollment.schoolYearId,
      sectionId: enrollment.class.sectionId,
    },
    orderBy: { order: "asc" },
  });

  const [published, yearReport, termReports] = await Promise.all([
    getPublishedTerms(active.id),
    computeStudentYearReport(active.id, enrollment.classId),
    Promise.all(
      terms.map(async (term) => ({
        term,
        report: await computeStudentTermReport(
          active.id,
          enrollment.classId,
          term.id
        ),
      }))
    ),
  ]);

  const { score } = await getResultLabels();
  // The term parents come for: the last one with grades.
  const latest =
    termReports.findLast(({ report }) => report.average !== null) ??
    termReports[0];

  return (
    <div className="flex flex-col gap-6">
      {header}

      <StoryLink child={active} />
      <HonourLink studentId={active.id} />

      <AnnualSummary
        year={yearReport}
        terms={termReports.map(({ term, report }) => ({
          term,
          average: report.average,
        }))}
      />

      {terms.length === 0 && <PortalEmpty message={t("results.noTerms")} />}

      {latest && (
        <TermTabs
          // Another child starts again from their own latest term.
          key={active.id}
          label={t("results.chooseTerm")}
          initial={latest.term.id}
          terms={termReports.map(({ term, report }, i) => ({
            id: term.id,
            name: periodName(term.name, locale),
            average: score(report.average),
            content: (
              <TermResults
                term={term}
                report={report}
                previous={termReports[i - 1]?.report}
                pdfHref={`/students/${active.id}/report-card?termId=${term.id}`}
                listenHref={
                  published.some((p) => p.id === term.id)
                    ? `/me/results/listen?term=${term.id}&child=${active.id}`
                    : null
                }
              />
            ),
          }))}
        />
      )}
    </div>
  );
}
