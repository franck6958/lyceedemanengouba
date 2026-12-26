import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { LessonRow } from "@/lib/teacher-attendance/types";
import { AttendanceBadge } from "./state-badge";

const ZONE = "Africa/Douala";

export function useMoments() {
  const format = useFormatter();
  return {
    day: (date: string) =>
      format.dateTime(new Date(date), {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    at: (at: string) =>
      format.dateTime(new Date(at), {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: ZONE,
      }),
    time: (at: string) =>
      format.dateTime(new Date(at), {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: ZONE,
      }),
  };
}

/** One lesson of a teacher, with its day when the list covers several. */
export function LessonLine({
  row,
  dated = false,
  badge = true,
  children,
}: {
  row: LessonRow;
  dated?: boolean;
  /** Not needed under a title that says it. */
  badge?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("teacherAttendance");
  const { day, at } = useMoments();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
      <p className="w-32 shrink-0 font-semibold tabular-nums">
        {dated && <span className="block first-letter:uppercase">{day(row.date)}</span>}
        {row.startTime} – {row.endTime}
      </p>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-bold wrap-break-word">
          {row.subject} · {row.className}
        </p>
        <p className="text-sm text-muted-foreground">
          {[
            row.room,
            row.state === "late" &&
              row.lateMinutes &&
              t("board.lateBy", { minutes: row.lateMinutes }),
            row.dueAt &&
              row.state === "awaiting" &&
              t("mine.before", { date: at(row.dueAt) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {children}
      </div>
      {badge && <AttendanceBadge state={row.state} />}
    </div>
  );
}
