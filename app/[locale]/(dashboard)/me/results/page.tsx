import { getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import {
  computeStudentTermReport,
  computeStudentYearReport,
} from "@/lib/grades";
import { mentionForAverage } from "@/lib/mentions";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";

const fmt = (n: number | null) => (n !== null ? n.toFixed(2) : "-");

export default async function MyResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const t = await getTranslations("portal");
  const locale = await getLocale();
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

  const mentionLabel = (avg: number | null) =>
    mentionForAverage(avg, locale === "en" ? "en" : "fr") ?? "-";

  return (
    <div className="flex flex-col gap-6">
      {header}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("results.annualTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-8 text-sm">
          <div>
            <p className="text-muted-foreground">{t("results.annualAverage")}</p>
            <p className="text-lg font-semibold">{fmt(yearReport.average)} / 20</p>
          </div>
          <div>
            <p className="text-muted-foreground">{t("results.annualRank")}</p>
            <p className="text-lg font-semibold">
              {yearReport.rank !== null
                ? `${yearReport.rank} / ${yearReport.classSize}`
                : "-"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">{t("results.mention")}</p>
            <p className="text-lg font-semibold">
              {mentionLabel(yearReport.average)}
            </p>
          </div>
        </CardContent>
      </Card>

      {terms.length === 0 && <PortalEmpty message={t("results.noTerms")} />}

      {termReports.map(({ term, report }) => {
        const hasGrades = report.subjects.some((s) => s.average !== null);
        return (
          <Card key={term.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm">{term.name}</CardTitle>
              <a
                href={`/students/${active.id}/report-card?termId=${term.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-xs font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
              >
                <Download className="size-3.5" />
                {t("results.downloadPdf")}
              </a>
            </CardHeader>
            <CardContent>
              {!hasGrades ? (
                <p className="text-sm text-muted-foreground">
                  {t("results.noGrades")}
                </p>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("results.subject")}</TableHead>
                        <TableHead>{t("results.coefficient")}</TableHead>
                        <TableHead>{t("results.average")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.subjects.map((s) => (
                        <TableRow key={s.subjectId}>
                          <TableCell>
                            {locale === "en" ? s.nameEn : s.nameFr}
                          </TableCell>
                          <TableCell>{s.coefficient}</TableCell>
                          <TableCell>{fmt(s.average)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="mt-4 flex flex-wrap gap-6 text-sm">
                    <span>
                      <span className="text-muted-foreground">
                        {t("results.termAverage")}:{" "}
                      </span>
                      <strong>{fmt(report.average)} / 20</strong>
                    </span>
                    <span>
                      <span className="text-muted-foreground">
                        {t("results.rank")}:{" "}
                      </span>
                      <strong>
                        {report.rank !== null
                          ? `${report.rank} / ${report.classSize}`
                          : "-"}
                      </strong>
                    </span>
                    <span>
                      <span className="text-muted-foreground">
                        {t("results.mention")}:{" "}
                      </span>
                      <strong>{mentionLabel(report.average)}</strong>
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
