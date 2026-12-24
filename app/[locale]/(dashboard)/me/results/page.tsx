import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import {
  computeStudentTermReport,
  computeStudentYearReport,
} from "@/lib/grades";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";
import { AnnualSummary, TermResults } from "./results-view";

export default async function MyResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const t = await getTranslations("portal");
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

  const [yearReport, termReports] = await Promise.all([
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

  return (
    <div className="flex flex-col gap-6">
      {header}

      <AnnualSummary
        year={yearReport}
        terms={termReports.map(({ term, report }) => ({
          term,
          average: report.average,
        }))}
      />

      {terms.length === 0 && <PortalEmpty message={t("results.noTerms")} />}

      {termReports.map(({ term, report }) => (
        <TermResults
          key={term.id}
          term={term}
          report={report}
          pdfHref={`/students/${active.id}/report-card?termId=${term.id}`}
        />
      ))}
    </div>
  );
}
