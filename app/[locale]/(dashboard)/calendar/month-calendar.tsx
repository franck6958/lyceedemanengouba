"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import type { CalendarEvent } from "@/lib/events";
import type { HolidayPeriod } from "@/lib/holidays";
import { addMonths } from "@/lib/month";
import { cn } from "@/lib/utils";
import { EventCard } from "./event-card";
import { EventDialog, type EventOptions } from "./event-dialog";

const ALL = "all";
/** Beyond this, a day of the grid says how many more there are. */
const SHOWN = 3;

export function MonthCalendar({
  month,
  days,
  today,
  events,
  holidays,
  classes,
  sections,
  canManage,
  canDeliberate,
}: {
  month: string;
  days: string[];
  today: string;
  events: CalendarEvent[];
  holidays: HolidayPeriod[];
  classes: { id: string; name: string; sectionId: string }[];
  sections: EventOptions["sections"];
  canManage: boolean;
  canDeliberate: boolean;
}) {
  const t = useTranslations("calendar");
  const format = useFormatter();
  const [classId, setClassId] = useState(ALL);
  const [editing, setEditing] = useState<{
    event: CalendarEvent | null;
    day: string;
  } | null>(null);

  const klass = classes.find((c) => c.id === classId);
  // A class is concerned by what is for its section or the whole school too.
  const shown = events.filter(
    (e) =>
      !klass ||
      (e.classId
        ? e.classId === klass.id
        : !e.sectionId || e.sectionId === klass.sectionId)
  );
  const on = <T extends { start: string; end: string }>(list: T[], day: string) =>
    list.filter((x) => x.start <= day && day <= x.end);
  const inMonth = (x: { start: string; end: string }) =>
    x.start.slice(0, 7) <= month && x.end.slice(0, 7) >= month;
  const list = shown.filter(inMonth);
  const off = holidays.filter(inMonth);
  const title = format.dateTime(new Date(`${month}-01`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  // Browsers and the server do not write date ranges alike.
  const short = (day: string) =>
    format.dateTime(new Date(day), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const defaultDay =
    today.slice(0, 7) === month ? today : `${month}-01`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button asChild variant="ghost" size="icon" className="size-11">
            <Link
              href={`/calendar?month=${addMonths(month, -1)}`}
              aria-label={t("previousMonth")}
            >
              <ChevronLeft />
            </Link>
          </Button>
          <h2
            aria-live="polite"
            className="min-w-36 text-center text-lg font-bold first-letter:uppercase"
          >
            {title}
          </h2>
          <Button asChild variant="ghost" size="icon" className="size-11">
            <Link
              href={`/calendar?month=${addMonths(month, 1)}`}
              aria-label={t("nextMonth")}
            >
              <ChevronRight />
            </Link>
          </Button>
          {month !== today.slice(0, 7) && (
            <Button asChild variant="outline" size="sm" className="ms-1">
              <Link href="/calendar">{t("thisMonth")}</Link>
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-3 max-sm:w-full">
          {classes.length > 0 && (
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger
                aria-label={t("class")}
                className="w-full data-[size=default]:h-11 sm:w-52"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("allClasses")}</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {canManage && (
            <Button
              className="h-11 max-sm:w-full"
              onClick={() => setEditing({ event: null, day: defaultDay })}
            >
              <Plus />
              {t("add")}
            </Button>
          )}
        </div>
      </div>

      {/* A phone is too narrow for seven columns: the list below is enough. */}
      <div
        role="grid"
        aria-label={title}
        className="overflow-hidden rounded-2xl border bg-card shadow-sm max-md:hidden"
      >
        <div role="row" className="grid grid-cols-7 border-b bg-table-head">
          {days.slice(0, 7).map((day) => (
            <span
              key={day}
              role="columnheader"
              className="py-2.5 text-center text-xs font-semibold text-table-head-foreground capitalize"
            >
              {format.dateTime(new Date(day), {
                weekday: "short",
                timeZone: "UTC",
              })}
            </span>
          ))}
        </div>
        {Array.from({ length: days.length / 7 }, (_, week) => (
          <div
            key={week}
            role="row"
            className="grid grid-cols-7 divide-x border-b last:border-b-0"
          >
            {days.slice(week * 7, week * 7 + 7).map((day) => {
              const holiday = on(holidays, day)[0];
              const here = on(shown, day);
              const outside = day.slice(0, 7) !== month;
              return (
                <div
                  key={day}
                  role="gridcell"
                  className={cn(
                    "flex min-h-28 min-w-0 flex-col gap-1 p-1.5",
                    outside && "bg-muted/40",
                    holiday && !outside && "bg-warning/8"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 place-items-center self-end rounded-full text-sm font-semibold tabular-nums",
                      outside && "text-muted-foreground/60",
                      day === today && "bg-brand-ink text-card"
                    )}
                  >
                    {Number(day.slice(8))}
                    {day === today && (
                      <span className="sr-only"> ({t("today")})</span>
                    )}
                  </span>
                  {holiday && (
                    <span
                      title={holiday.name}
                      className="truncate rounded-md px-1.5 py-0.5 text-xs text-muted-foreground"
                    >
                      {holiday.name}
                    </span>
                  )}
                  {here.slice(0, SHOWN).map((e) => (
                    <a
                      key={e.id}
                      href={`#event-${e.id}`}
                      title={e.title}
                      className={cn(
                        "truncate rounded-md px-1.5 py-1 text-xs font-semibold hover:brightness-95",
                        e.kind === "exam"
                          ? "bg-brand-soft text-brand-ink"
                          : "bg-success/12 text-success"
                      )}
                    >
                      {e.startTime && e.start === day && `${e.startTime} `}
                      {e.className && `${e.className} · `}
                      {e.title}
                    </a>
                  ))}
                  {here.length > SHOWN && (
                    <span className="px-1.5 text-xs text-muted-foreground">
                      {t("more", { count: here.length - SHOWN })}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {off.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {off.map((h) => (
            <li
              key={h.id}
              className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm"
            >
              <CalendarOff aria-hidden className="size-4 text-warning" />
              <span className="font-semibold">{h.name}</span>
              <span className="text-muted-foreground">
                {h.start === h.end
                  ? short(h.start)
                  : t("period", { start: short(h.start), end: short(h.end) })}
              </span>
            </li>
          ))}
        </ul>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={t("emptyTitle")}
          text={t(canManage ? "emptyManage" : "emptyText")}
        />
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {list.map((e) => (
            <EventCard
              key={e.id}
              event={e}
              today={today}
              canManage={canManage}
              canDeliberate={canDeliberate}
              onEdit={() => setEditing({ event: e, day: e.start })}
            />
          ))}
        </ul>
      )}

      {editing && (
        <EventDialog
          key={editing.event?.id ?? "new"}
          event={editing.event}
          day={editing.day}
          classes={classes}
          sections={sections}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
