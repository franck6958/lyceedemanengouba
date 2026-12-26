import { useFormatter, useTranslations } from "next-intl";
import { CalendarClock, CalendarRange, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { HolidayPeriod } from "@/lib/holidays";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

/** Days from one YYYY-MM-DD to another. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** "Ramadan (date to confirm)": the remark is set apart from the name. */
const REMARK = /^(.+?)\s*\((date[^)]*confirm[^)]*)\)$/i;

/** One holiday, as a page of a calendar. */
export function HolidayCard({
  holiday,
  today,
  featured,
  disabled,
  onEdit,
  onDelete,
}: {
  holiday: HolidayPeriod;
  today: string;
  /** Under way, or the next to come. */
  featured: boolean;
  disabled: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("holidays");
  const tCommon = useTranslations("common");
  const format = useFormatter();

  const start = new Date(holiday.start);
  const length = daysBetween(holiday.start, holiday.end) + 1;
  const isPast = holiday.end < today;
  const isNow = !isPast && holiday.start <= today;
  const [, name, remark] = REMARK.exec(holiday.name) ?? [null, holiday.name];
  const day = (date: string) =>
    format.dateTime(new Date(date), { dateStyle: "medium", timeZone: "UTC" });

  return (
    <li
      className={cn(
        "flex items-center gap-4 rounded-2xl border p-3 pe-2 transition-[border-color,box-shadow] sm:p-4 sm:pe-3",
        featured
          ? "border-primary/50 bg-grad-soft shadow-sm"
          : "bg-card hover:border-primary/40 hover:shadow-sm"
      )}
    >
      <span
        aria-hidden
        className="flex w-15 shrink-0 flex-col overflow-hidden rounded-xl border bg-card text-center shadow-xs"
      >
        <span
          className={cn(
            "py-1 text-[0.7rem] leading-none font-bold tracking-wide uppercase",
            isPast
              ? "bg-muted text-muted-foreground"
              : "bg-brand-ink text-card"
          )}
        >
          {format.dateTime(start, { month: "short", timeZone: "UTC" })}
        </span>
        <span
          className={cn(
            "py-1.5 text-2xl leading-none font-bold tabular-nums",
            isPast && "text-muted-foreground"
          )}
        >
          {format.dateTime(start, { day: "numeric", timeZone: "UTC" })}
        </span>
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "font-bold wrap-anywhere",
            isPast && "text-muted-foreground"
          )}
        >
          {name}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground first-letter:uppercase">
          {length === 1
            ? format.dateTime(start, { dateStyle: "full", timeZone: "UTC" })
            : t("period", { start: day(holiday.start), end: day(holiday.end) })}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge
            variant={isNow ? "default" : "secondary"}
            className={cn(featured && "bg-card")}
          >
            {isNow && (
              <span aria-hidden className="size-1.5 rounded-full bg-success" />
            )}
            {isPast
              ? t("past")
              : isNow
                ? t("underWay")
                : t("inDays", { count: daysBetween(today, holiday.start) })}
          </Badge>
          {length > 1 && (
            <Badge variant="secondary" className={cn(featured && "bg-card")}>
              <CalendarRange aria-hidden />
              {t("length", { count: length })}
            </Badge>
          )}
          {remark && (
            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
              <CalendarClock aria-hidden />
              {remark.charAt(0).toUpperCase() + remark.slice(1)}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex shrink-0 max-sm:flex-col sm:gap-1">
        <Button
          size="icon"
          variant="ghost"
          disabled={disabled}
          aria-label={`${tCommon("edit")} : ${holiday.name}`}
          title={tCommon("edit")}
          onClick={onEdit}
          className="text-muted-foreground"
        >
          <Pencil />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          disabled={disabled}
          aria-label={`${tCommon("delete")} : ${holiday.name}`}
          title={tCommon("delete")}
          onClick={onDelete}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
