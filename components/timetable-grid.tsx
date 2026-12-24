"use client";

import { type CSSProperties, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, DoorOpen, Trash2, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

export type GridLesson = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string | null;
  room: string | null;
  className?: string;
};

const PX_PER_MINUTE = 1.5;
/** Hour labels closer than this would overlap. */
const MIN_LABEL_GAP = 18;

/** One hue per subject (or class); mixed into the card colour so both themes work. */
const HUES = [
  "#a978fa",
  "#14b8a6",
  "#f59e0b",
  "#3b82f6",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#06b6d4",
  "#ef4444",
  "#6366f1",
  "#a16207",
  "#64748b",
];

const toMinutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const tint = (hue: string): CSSProperties => ({
  backgroundColor: `color-mix(in srgb, ${hue} 14%, var(--card))`,
  borderColor: `color-mix(in srgb, ${hue} 38%, var(--card))`,
});

/** The time at the school (UTC+1 all year round), as "YYYY-MM-DDTHH:MM". */
const readClock = () =>
  new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16);
const watchClock = (onChange: () => void) => {
  const timer = setInterval(onChange, 20_000);
  return () => clearInterval(timer);
};
/** Unknown while the server renders: the page may be shown much later. */
const noClock = () => "";

const capitalize = (text: string) =>
  text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Overlapping lessons share the column width instead of hiding each other. */
function placeInLanes(items: GridLesson[]) {
  const placed: { lesson: GridLesson; lane: number; lanes: number }[] = [];
  let group: typeof placed = [];
  let laneEnds: string[] = [];
  for (const lesson of items) {
    if (laneEnds.every((end) => end <= lesson.startTime)) {
      group = [];
      laneEnds = [];
    }
    const free = laneEnds.findIndex((end) => end <= lesson.startTime);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = lesson.endTime;
    const entry = { lesson, lane, lanes: 1 };
    group.push(entry);
    placed.push(entry);
    for (const e of group) e.lanes = laneEnds.length;
  }
  return placed;
}

/** Stretches of the day when no lesson takes place on any day. */
function findBreaks(lessons: GridLesson[]) {
  const breaks: { start: number; end: number }[] = [];
  let end: number | null = null;
  for (const l of [...lessons].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )) {
    const start = toMinutes(l.startTime);
    if (end !== null && start > end) breaks.push({ start: end, end: start });
    end = Math.max(end ?? 0, toMinutes(l.endTime));
  }
  return breaks;
}

/**
 * Weekly timetable. Wide containers get a time-scaled week, narrow ones a
 * day picker with that day's lessons. Passing `onDelete` renders a delete
 * control on each lesson.
 */
export function TimetableGrid({
  lessons,
  dayLabels,
  emptyLabel,
  holidays,
  onDelete,
  showClass = false,
}: {
  lessons: GridLesson[];
  dayLabels: string[];
  emptyLabel: string;
  /** No lesson is under way on these days (YYYY-MM-DD, both ends included). */
  holidays: { start: string; end: string }[];
  onDelete?: (id: string) => void;
  showClass?: boolean;
}) {
  const t = useTranslations("timetable");
  const clock = useSyncExternalStore(watchClock, readClock, noClock);
  const [picked, setPicked] = useState<number | null>(null);

  if (lessons.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </p>
    );
  }

  const [date, time = ""] = clock.split("T");
  const today = clock ? new Date(date).getUTCDay() : null;
  const onHoliday = holidays.some((h) => h.start <= date && date <= h.end);
  const isNow = (l: GridLesson) =>
    !onHoliday &&
    l.dayOfWeek === today &&
    l.startTime <= time &&
    time < l.endTime;

  // Saturday only takes up room when the class actually has lessons then.
  const days = dayLabels
    .map((label, i) => ({
      day: i + 1,
      label,
      items: lessons
        .filter((l) => l.dayOfWeek === i + 1)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }))
    .filter(({ day, items }) => day < 6 || items.length > 0);
  const selected = days.find((d) => d.day === (picked ?? today)) ?? days[0];

  // A class reads its week by subject, a teacher reads it by class.
  const byClass = (l: GridLesson) => showClass && !!l.className;
  const nameOf = (l: GridLesson) =>
    byClass(l) ? l.className! : capitalize(l.subject);
  const names = [...new Set(lessons.map(nameOf))].sort();
  const hueOf = (l: GridLesson) => HUES[names.indexOf(nameOf(l)) % HUES.length];

  const dayStart = Math.min(...lessons.map((l) => toMinutes(l.startTime)));
  const dayEnd = Math.max(...lessons.map((l) => toMinutes(l.endTime)));
  const offset = (minutes: number) => (minutes - dayStart) * PX_PER_MINUTE;
  const breaks = findBreaks(lessons);
  const now = time && !onHoliday ? toMinutes(time) : -1;

  const marks: string[] = [];
  for (const time of [
    ...new Set(lessons.flatMap((l) => [l.startTime, l.endTime])),
  ].sort()) {
    const last = marks.at(-1);
    if (
      !last ||
      offset(toMinutes(time)) - offset(toMinutes(last)) >= MIN_LABEL_GAP
    ) {
      marks.push(time);
    }
  }

  const deleteButton = (l: GridLesson) =>
    onDelete && (
      <button
        type="button"
        onClick={() => onDelete(l.id)}
        aria-label={`${t("delete")} : ${l.subject}, ${l.startTime}`}
        className="-m-1 shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:text-destructive"
      >
        <Trash2 className="size-3.5" />
      </button>
    );

  const columns = {
    gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))`,
  };

  return (
    <div className="@container">
      {/* Narrow: one day at a time */}
      <div className="flex flex-col gap-4 @3xl:hidden">
        <div
          className="grid gap-1 rounded-xl bg-muted p-1"
          style={{
            gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
          }}
        >
          {days.map(({ day, label }) => (
            <button
              key={day}
              type="button"
              aria-pressed={day === selected.day}
              aria-label={label}
              onClick={() => setPicked(day)}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center rounded-lg text-sm font-semibold transition-colors",
                day === selected.day
                  ? "bg-card text-brand-ink shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label.slice(0, 3)}
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 size-1 rounded-full",
                  day === today && "bg-primary"
                )}
              />
            </button>
          ))}
        </div>
        <h2 className="text-lg font-bold tracking-tight">
          {selected.label}
          {selected.day === today && (
            <span className="ml-2 text-sm font-medium text-brand-ink">
              {t("today")}
            </span>
          )}
        </h2>
        {selected.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("noLessonDay")}
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {selected.items.map((l) => (
              <li key={l.id} className="flex gap-3">
                <div className="w-11 shrink-0 pt-3 text-right text-sm tabular-nums">
                  <p className="font-semibold">{l.startTime}</p>
                  <p className="text-muted-foreground">{l.endTime}</p>
                </div>
                <div
                  className={cn(
                    "flex min-w-0 flex-1 items-start justify-between gap-2 rounded-xl border p-3",
                    isNow(l) && "ring-2 ring-brand-ink"
                  )}
                  style={tint(hueOf(l))}
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{nameOf(l)}</p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                      {byClass(l) && (
                        <Detail icon={BookOpen} text={capitalize(l.subject)} />
                      )}
                      {l.room && <Detail icon={DoorOpen} text={l.room} />}
                      {l.teacher && (
                        <Detail icon={UserRound} text={l.teacher} />
                      )}
                    </div>
                  </div>
                  {isNow(l) && (
                    <span className="shrink-0 rounded-full bg-brand-ink px-2.5 py-0.5 text-xs font-medium text-card">
                      {t("now")}
                    </span>
                  )}
                  {deleteButton(l)}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Wide: the whole week, to scale */}
      <div className="hidden @3xl:block">
        <div className="grid gap-x-2 pb-4" style={columns}>
          <span />
          {days.map(({ day, label }) => (
            <h2
              key={day}
              aria-current={day === today ? "date" : undefined}
              className={cn(
                "rounded-lg py-2 text-center text-sm font-semibold",
                day === today && "bg-brand-ink text-card"
              )}
            >
              {label}
            </h2>
          ))}
        </div>
        <div
          className="relative mb-2 grid gap-x-2"
          style={{ ...columns, height: offset(dayEnd) }}
        >
          {marks.map((time) => (
            <div
              key={time}
              aria-hidden
              className="absolute inset-x-0 flex -translate-y-1/2 items-center"
              style={{ top: offset(toMinutes(time)) }}
            >
              <span className="w-13 shrink-0 text-xs tabular-nums text-muted-foreground">
                {time}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
          ))}
          {breaks.map(({ start, end }) => (
            <div
              key={start}
              className="absolute left-15 right-0 flex items-center justify-center rounded-md bg-muted text-xs font-medium text-muted-foreground"
              style={{
                top: offset(start) + 1,
                height: (end - start) * PX_PER_MINUTE - 2,
              }}
            >
              {(end - start) * PX_PER_MINUTE >= MIN_LABEL_GAP && t("break")}
            </div>
          ))}
          <span />
          {days.map(({ day, label, items }) => (
            <ol key={day} aria-label={label} className="relative">
              {placeInLanes(items).map(({ lesson: l, lane, lanes }) => {
                const start = toMinutes(l.startTime);
                const height =
                  (toMinutes(l.endTime) - start) * PX_PER_MINUTE - 4;
                const tall = height >= 110;
                const who = byClass(l) ? capitalize(l.subject) : l.teacher;
                return (
                  <li
                    key={l.id}
                    title={[
                      `${l.startTime}–${l.endTime}`,
                      nameOf(l),
                      who,
                      l.room,
                    ]
                      .filter(Boolean)
                      .join("\n")}
                    className={cn(
                      "absolute flex flex-col overflow-hidden wrap-break-word hyphens-auto rounded-lg border px-2.5 py-1.5 text-xs leading-4",
                      isNow(l) && "ring-2 ring-brand-ink"
                    )}
                    style={{
                      ...tint(hueOf(l)),
                      top: offset(start) + 2,
                      height,
                      left: `${(lane / lanes) * 100}%`,
                      width: `${100 / lanes}%`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 text-muted-foreground">
                      <span className="tabular-nums">
                        {l.startTime}–{l.endTime}
                      </span>
                      {deleteButton(l)}
                    </div>
                    <p
                      className={cn(
                        "shrink-0 font-semibold text-foreground",
                        tall
                          ? "mt-0.5 line-clamp-3 text-sm leading-[1.15rem]"
                          : height >= 72
                            ? "line-clamp-2"
                            : "truncate"
                      )}
                    >
                      {nameOf(l)}
                    </p>
                    {tall ? (
                      <div className="mt-auto text-muted-foreground">
                        {who && <p className="line-clamp-2">{who}</p>}
                        {l.room && <p className="truncate">{l.room}</p>}
                      </div>
                    ) : (
                      <p className="mt-auto truncate text-muted-foreground">
                        {[l.room, who].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </li>
                );
              })}
              {day === today && now >= dayStart && now <= dayEnd && (
                <li
                  aria-hidden
                  className="pointer-events-none absolute -left-1.5 size-3 -translate-y-1/2 rounded-full border-2 border-card bg-destructive"
                  style={{ top: offset(now) }}
                />
              )}
            </ol>
          ))}
        </div>
      </div>
    </div>
  );
}

function Detail({ icon: Icon, text }: { icon: typeof BookOpen; text: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {text}
    </span>
  );
}
