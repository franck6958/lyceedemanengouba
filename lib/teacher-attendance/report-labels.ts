import type { ReportTeacher } from "./queries";

/** Columns of the monthly report, on screen, on paper and in Excel. */
export const REPORT_COLUMNS = [
  "planned",
  "present",
  "late",
  "lateMinutes",
  "justified",
  "unjustified",
  "open",
  "missedHours",
  "unknown",
  "rate",
] as const;
export type ReportColumn = (typeof REPORT_COLUMNS)[number];

/** As a number: hours with one decimal, the rate as a percentage. */
export function reportValue(t: ReportTeacher, column: ReportColumn) {
  if (column === "missedHours") return Math.round(t.missedMinutes / 6) / 10;
  if (column === "rate") return t.rate === null ? null : Math.round(t.rate * 100);
  return t[column];
}
export const reportText = (t: ReportTeacher, column: ReportColumn, locale: string) => {
  const value = reportValue(t, column);
  if (value === null) return "—";
  return `${value.toLocaleString(locale)}${column === "rate" ? " %" : ""}`;
};
