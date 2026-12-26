import { ArrowLeft, CalendarX2 } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { Panel } from "@/components/lesson-book/ui";
import { ExcuseCard } from "@/components/teacher-attendance/excuse-card";
import { LessonLine } from "@/components/teacher-attendance/lesson-line";
import { MonthPicker } from "@/components/teacher-attendance/month-picker";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { isMonth } from "@/lib/month";
import { getHistory } from "@/lib/teacher-attendance/queries";
import {
  REPORT_COLUMNS,
  reportText,
} from "@/lib/teacher-attendance/report-labels";
import { DECIDERS } from "@/lib/teacher-attendance/rules";
import { ForgetDevices } from "./forget-devices";

/** Everything about one teacher, month by month. */
export default async function HistoryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/teacher-attendance/staff/[id]">) {
  const profile = await requireRole(...DECIDERS);
  const [{ id }, query, locale] = await Promise.all([
    params,
    searchParams,
    getLocale(),
  ]);
  const current = schoolToday().slice(0, 7);
  const month =
    typeof query.month === "string" &&
    isMonth(query.month) &&
    query.month <= current
      ? query.month
      : current;
  const [t, history] = await Promise.all([
    getTranslations("teacherAttendance"),
    getHistory(profile, id, month, locale),
  ]);
  if (!history) notFound();
  const { staff, totals, rows, excuses } = history;

  return (
    <>
      <div className="flex flex-col gap-3">
        <Button asChild variant="ghost" className="-ml-3 self-start">
          <Link href={`/teacher-attendance/report?month=${month}`}>
            <ArrowLeft />
            {t("history.back")}
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold wrap-break-word">{staff.name}</h2>
            <p className="text-muted-foreground">
              {[staff.position, staff.phone].filter(Boolean).join(" · ")}
            </p>
          </div>
          <MonthPicker month={month} max={current} />
        </div>
      </div>
      {totals && (
        <dl className="grid grid-cols-2 gap-x-6 rounded-lg border bg-card px-4 py-2 sm:grid-cols-3 sm:px-5 lg:grid-cols-5">
          {REPORT_COLUMNS.map((c) => (
            <div key={c} className="flex flex-col-reverse justify-end py-2">
              <dt className="text-sm leading-snug text-muted-foreground">
                {t(`report.${c}`)}
              </dt>
              <dd className="text-xl font-bold tabular-nums">
                {reportText(totals, c, locale)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length === 0 ? (
        <EmptyState
          icon={CalendarX2}
          title={t("history.empty")}
          text={t("report.emptyText")}
        />
      ) : (
        <Panel title={t("history.lessons")}>
          <ul className="-my-3 divide-y">
            {rows.map((r) => (
              <li key={r.key} className="flex py-3">
                <LessonLine row={r} dated>
                  {r.note && <p className="text-sm">{r.note}</p>}
                </LessonLine>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {excuses.length > 0 && (
        <Panel title={t("history.excuses")}>
          <ul className="-my-5 divide-y">
            {excuses.map((e) => (
              <li key={e.id} className="py-5">
                <ExcuseCard excuse={e} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <ForgetDevices staffId={staff.id} />
    </>
  );
}
