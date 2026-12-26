import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createFormatter, createTranslator } from "next-intl";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { buildWorkbook, safeFilename, XLSX_CONTENT_TYPE } from "@/lib/exports";
import { isMonth } from "@/lib/month";
import { getReport } from "@/lib/teacher-attendance/queries";
import {
  REPORT_COLUMNS,
  reportText,
  reportValue,
} from "@/lib/teacher-attendance/report-labels";
import { DECIDERS } from "@/lib/teacher-attendance/rules";
import { ReportDocument } from "./report-document";

/** The monthly report, on paper or in Excel. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> }
) {
  const profile = await requireSession();
  if (!DECIDERS.includes(profile.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const query = request.nextUrl.searchParams;
  const asked = query.get("month") ?? undefined;
  const month = isMonth(asked) ? asked : schoolToday().slice(0, 7);
  const excel = query.get("format") === "xlsx";
  const locale = (await params).locale === "en" ? "en" : "fr";
  const [report, messages] = await Promise.all([
    getReport(profile, month, locale),
    import(`@/messages/${locale}.json`).then((m) => m.default),
  ]);
  const t = createTranslator({
    locale,
    messages,
    namespace: "teacherAttendance",
  });
  const format = createFormatter({
    locale: locale === "en" ? "en-GB" : "fr-FR",
    timeZone: "Africa/Douala",
  });
  const day = (date: string) => date.split("-").reverse().join("/");
  const columns = REPORT_COLUMNS.map((key) => ({
    key,
    label: t(`report.${key}`),
  }));
  const status = (d: (typeof report.details)[number]) =>
    d.status === "late" && d.lateMinutes
      ? `${t("states.late")} (${d.lateMinutes} min)`
      : t(`states.${d.status}`);
  const detailColumns = [
    "date",
    "time",
    "teacher",
    "class",
    "subject",
    "status",
    "reason",
  ] as const;
  const details = report.details.map((d) => ({
    date: day(d.date),
    time: `${d.startTime} – ${d.endTime}`,
    teacher: d.teacher,
    class: d.className,
    subject: d.subject,
    status: status(d),
    reason: d.reason ? t(`reasons.${d.reason}`) : "",
  }));

  const body = excel
    ? await buildWorkbook([
        {
          name: `${t("tabs.report")} ${month}`,
          columns: [
            { header: t("report.teacher"), key: "teacher", width: 34 },
            ...columns.map((c) => ({
              header: c.key === "rate" ? `${c.label} (%)` : c.label,
              key: c.key,
              width: 18,
            })),
          ],
          rows: report.teachers.map((r) => ({
            teacher: r.teacher,
            ...Object.fromEntries(
              REPORT_COLUMNS.map((c) => [c, reportValue(r, c)])
            ),
          })),
        },
        {
          name: t("report.details"),
          columns: detailColumns.map((key) => ({
            header: t(`report.${key}`),
            key,
            width: key === "teacher" ? 34 : 20,
          })),
          rows: details,
        },
      ])
    : new Uint8Array(
        await renderToBuffer(
          createElement(ReportDocument, {
            title: t("title"),
            month: format.dateTime(new Date(`${month}-15`), {
              month: "long",
              year: "numeric",
            }),
            printed: t("report.printed", {
              date: format.dateTime(new Date(), {
                dateStyle: "short",
                timeStyle: "short",
              }),
            }),
            confidential: t("report.confidential"),
            hint: t("report.unknownHint"),
            empty: t("report.empty"),
            teacher: t("report.teacher"),
            columns: columns.map((c) => c.label),
            rows: report.teachers.map((r) => ({
              id: r.staffId,
              teacher: r.teacher,
              values: REPORT_COLUMNS.map((c) => reportText(r, c, locale)),
            })),
            detailsTitle: t("report.details"),
            detailColumns: detailColumns.map((c) => t(`report.${c}`)),
            details: details.map((d) => detailColumns.map((c) => d[c])),
          }) as unknown as ReactElement<DocumentProps>
        )
      );

  await logAudit(profile, "export", "teacher_attendance_report", undefined, {
    month,
    format: excel ? "xlsx" : "pdf",
  });
  const name = safeFilename(`${t("report.file")}-${month}`);
  return new NextResponse(body, {
    headers: {
      "Content-Type": excel ? XLSX_CONTENT_TYPE : "application/pdf",
      "Content-Disposition": excel
        ? `attachment; filename="${name}.xlsx"`
        : `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
