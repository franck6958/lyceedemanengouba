"use client";

import { useFormatter, useTranslations } from "next-intl";
import { CalendarClock, Clock, type LucideIcon } from "lucide-react";
import type { GridLesson } from "@/components/timetable-grid";
import { useSchoolClock } from "@/lib/use-school-clock";
import { cn } from "@/lib/utils";

const DAY = 24 * 60 * 60 * 1000;

const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/** The lessons under way at that time, and the first ones still to come. */
function around(
  lessons: GridLesson[],
  holidays: { start: string; end: string }[],
  clock: string
) {
  const [today, time] = clock.split("T");
  let current: GridLesson[] = [];
  for (let inDays = 0; inDays <= 366; inDays++) {
    const day = new Date(new Date(today).getTime() + inDays * DAY);
    const date = day.toISOString().slice(0, 10);
    if (holidays.some((h) => h.start <= date && date <= h.end)) continue;
    const ofDay = lessons.filter((l) => l.dayOfWeek === day.getUTCDay());
    if (inDays === 0) {
      current = ofDay.filter((l) => l.startTime <= time && time < l.endTime);
    }
    const toCome = ofDay
      .filter((l) => inDays > 0 || l.startTime > time)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    if (toCome.length > 0) {
      const next = toCome.filter((l) => l.startTime === toCome[0].startTime);
      return { current, next, day, inDays };
    }
  }
  return { current, next: [], day: null, inDays: 0 };
}

/** Above a timetable: the lesson under way, the next one, and the week's load. */
export function TimetableOverview({
  lessons,
  holidays,
  showClass = false,
}: {
  lessons: GridLesson[];
  holidays: { start: string; end: string }[];
  showClass?: boolean;
}) {
  const t = useTranslations("timetable");
  const format = useFormatter();
  const clock = useSchoolClock();

  if (lessons.length === 0) return null;

  const total = lessons.reduce(
    (sum, l) => sum + minutes(l.endTime) - minutes(l.startTime),
    0
  );
  const names = new Set(
    lessons.map((l) => (showClass && l.className) || l.subject)
  );
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const figures = [
    { label: t("weekLessons"), value: String(lessons.length) },
    {
      label: t("weekHours"),
      value: `${hours} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`,
    },
    {
      label: showClass ? t("weekClasses") : t("weekSubjects"),
      value: String(names.size),
    },
  ];

  const { current, next, day, inDays } = clock
    ? around(lessons, holidays, clock)
    : { current: [], next: [], day: null, inDays: 0 };
  const when =
    day &&
    (inDays === 0
      ? t("today")
      : inDays === 1
        ? t("tomorrow")
        : format.dateTime(day, {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          }));

  return (
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
      <Moment
        icon={Clock}
        label={t("now")}
        lessons={current}
        empty={clock ? t("nothingNow") : ""}
        showClass={showClass}
        strong
      />
      <Moment
        icon={CalendarClock}
        label={t("next")}
        when={when}
        lessons={next}
        empty={clock ? t("nothingNext") : ""}
        showClass={showClass}
      />
      <dl className="grid grid-cols-3 divide-x rounded-2xl border bg-card py-4 shadow-sm sm:col-span-2 lg:col-span-1">
        {figures.map(({ label, value }) => (
          <div
            key={label}
            className="flex flex-col-reverse items-center justify-center gap-0.5 px-3 text-center lg:min-w-24"
          >
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-bold tracking-tight whitespace-nowrap tabular-nums">
              <bdi dir="ltr">{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Moment({
  icon: Icon,
  label,
  when,
  lessons,
  empty,
  showClass,
  strong = false,
}: {
  icon: LucideIcon;
  label: string;
  when?: string | null;
  lessons: GridLesson[];
  empty: string;
  showClass: boolean;
  strong?: boolean;
}) {
  const [first] = lessons;
  const list = (values: (string | null | undefined)[]) =>
    [...new Set(values.filter(Boolean))].join(", ");
  const subjects = list(lessons.map((l) => l.subject));
  const classes = showClass ? list(lessons.map((l) => l.className)) : "";

  return (
    <div
      className={cn(
        "flex min-h-28 min-w-0 items-start gap-4 rounded-2xl border p-4 shadow-sm sm:p-5",
        strong && first ? "bg-grad-soft" : "bg-card"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          strong && first
            ? "bg-card text-brand-ink shadow-sm"
            : strong
              ? "chip-lavender"
              : "chip-aqua"
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-brand-ink">
          {label}
          {when && (
            <span className="font-medium text-muted-foreground"> · {when}</span>
          )}
        </p>
        {first ? (
          <>
            <p className="mt-0.5 font-bold tracking-tight wrap-break-word first-letter:uppercase">
              {classes || subjects}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {[
                `${first.startTime}–${first.endTime}`,
                classes && subjects,
                list(lessons.map((l) => l.room)),
                list(lessons.map((l) => l.teacher)),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-muted-foreground">{empty}</p>
        )}
      </div>
    </div>
  );
}
