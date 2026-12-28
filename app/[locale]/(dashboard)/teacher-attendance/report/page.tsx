import { FileSpreadsheet, FileText, FileX2 } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { initialsOf, RowTile } from "@/components/row-tile";
import { EmptyState } from "@/components/empty-state";
import { PagedTable } from "@/components/paged-list";
import { MonthPicker } from "@/components/teacher-attendance/month-picker";
import { Button } from "@/components/ui/button";
import {
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { isMonth } from "@/lib/month";
import { getReport } from "@/lib/teacher-attendance/queries";
import {
  REPORT_COLUMNS,
  reportText,
  type ReportColumn,
} from "@/lib/teacher-attendance/report-labels";
import { DECIDERS } from "@/lib/teacher-attendance/rules";
import { cn } from "@/lib/utils";

/** Shown when there is room; the files have them. */
const WIDE_ONLY: ReportColumn[] = ["lateMinutes", "open"];
/** The others are one tap away, in the history of the teacher. */
const ON_PHONE: ReportColumn[] = ["late", "unjustified"];

export default async function ReportPage({
  searchParams,
}: PageProps<"/[locale]/teacher-attendance/report">) {
  const profile = await requireRole(...DECIDERS);
  const asked = (await searchParams).month;
  const current = schoolToday().slice(0, 7);
  const month =
    typeof asked === "string" && isMonth(asked) && asked <= current
      ? asked
      : current;
  const locale = await getLocale();
  const [t, report] = await Promise.all([
    getTranslations("teacherAttendance.report"),
    getReport(profile, month, locale),
  ]);
  const file = (format: string) =>
    `/${locale}/teacher-attendance/report/export?month=${month}&format=${format}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker month={month} max={current} />
        {report.teachers.length > 0 && (
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <a href={file("pdf")} target="_blank" rel="noreferrer">
                <FileText />
                {t("pdf")}
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={file("xlsx")} download>
                <FileSpreadsheet />
                {t("excel")}
              </a>
            </Button>
          </div>
        )}
      </div>
      {report.teachers.length === 0 ? (
        <EmptyState icon={FileX2} title={t("empty")} text={t("emptyText")} />
      ) : (
        <>
          <PagedTable
            // Another month starts again at the first page.
            key={month}
            header={
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-normal">{t("teacher")}</TableHead>
                  {REPORT_COLUMNS.map((c) => (
                    <TableHead
                      key={c}
                      className={cn(
                        "px-2 text-end align-bottom whitespace-normal",
                        !ON_PHONE.includes(c) && "max-lg:hidden",
                        WIDE_ONLY.includes(c) && "max-2xl:hidden"
                      )}
                    >
                      {t(c)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
            }
            rows={report.teachers.map((r) => (
            <TableRow key={r.staffId}>
              <TableCell className="p-0 whitespace-normal">
                <Link
                  href={`/teacher-attendance/staff/${r.staffId}?month=${month}`}
                  className="flex min-h-11 items-center gap-3 min-w-28 px-3 py-2 font-semibold wrap-break-word text-brand-ink underline-offset-4 hover:underline"
                >
                  <RowTile tone="teal" className="max-lg:hidden">
                    {initialsOf(r.teacher)}
                  </RowTile>
                  {r.teacher}
                </Link>
              </TableCell>
              {REPORT_COLUMNS.map((c) => (
                <TableCell
                  key={c}
                  className={cn(
                    "px-2 text-end text-base tabular-nums",
                    !ON_PHONE.includes(c) && "max-lg:hidden",
                    WIDE_ONLY.includes(c) && "max-2xl:hidden",
                    c === "unjustified" &&
                      r.unjustified > 0 &&
                      "font-bold text-[var(--state-late)]"
                  )}
                >
                  {reportText(r, c, locale)}
                </TableCell>
              ))}
            </TableRow>
            ))}
          />
          <p className="text-sm text-muted-foreground max-lg:hidden">
            {t("unknownHint")}
          </p>
        </>
      )}
    </>
  );
}
