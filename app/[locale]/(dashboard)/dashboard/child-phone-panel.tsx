import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { LinkPending } from "@/components/link-pending";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { getUpcomingHolidays } from "@/lib/holidays";
import type { Child } from "@/lib/portal";
import { getClassLessons, nextLessonDay } from "@/lib/timetable";
import { cn } from "@/lib/utils";
import { getFigures, NOTE_TONES } from "./home-parts";

/** A child's next lesson and figures, stacked for a phone. */
export async function ChildPhonePanel({
  child,
  establishmentId,
}: {
  child: Child;
  establishmentId: string;
}) {
  const t = await getTranslations("dashboard.home");
  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-bold tracking-tight">
        {child.lastName} {child.firstName}
        <span className="block text-sm font-normal tracking-normal text-muted-foreground">
          {child.class?.name ?? t("notEnrolled")}
        </span>
      </h3>
      {child.class && (
        <Suspense fallback={<Skeleton className="h-29 rounded-2xl" />}>
          <NextLesson
            classId={child.class.id}
            childId={child.id}
            establishmentId={establishmentId}
          />
        </Suspense>
      )}
      <Suspense fallback={<Skeleton className="h-52 rounded-2xl" />}>
        <FigureList child={child} />
      </Suspense>
    </div>
  );
}

async function NextLesson({
  classId,
  childId,
  establishmentId,
}: {
  classId: string;
  childId: string;
  establishmentId: string;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getLocale(),
  ]);
  const [lessons, holidays] = await Promise.all([
    getClassLessons(classId, locale),
    getUpcomingHolidays(establishmentId),
  ]);
  const day = nextLessonDay(lessons, new Date(), holidays);
  const lesson = day?.lessons.find((l) => l.state !== "past");
  if (!day || !lesson) return null;

  const when =
    day.inDays > 0 &&
    format.dateTime(day.date, {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  return (
    <Link
      href={`/me/timetable?child=${childId}`}
      className="block rounded-2xl bg-brand-ink px-5 py-4 text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="block text-sm">
        {t(lesson.state === "now" ? "currentLesson" : "nextLesson")}
        {when && `, ${when}`}
      </span>
      <span className="mt-1 block text-xl font-bold leading-tight tracking-tight first-letter:uppercase">
        {lesson.subject}
      </span>
      <span className="mt-1 block text-sm tabular-nums">
        {lesson.startTime} – {lesson.endTime}
        {lesson.room && ` · ${lesson.room}`}
      </span>
    </Link>
  );
}

async function FigureList({ child }: { child: Child }) {
  const figures = await getFigures(child);
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
      {figures.map(({ key, icon: Icon, label, value, note, tone, extra }) => (
        <li key={key}>
          <Link
            href={`/me/${key}?child=${child.id}`}
            className="flex min-h-17 items-center gap-4 px-4 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
          >
            <span className="shrink-0 text-brand-ink [&_svg]:size-6">
              <LinkPending>
                <Icon aria-hidden />
              </LinkPending>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted-foreground">{label}</span>
              <span className="block font-semibold">{value}</span>
              {extra && (
                <span className="block text-xs text-muted-foreground">{extra}</span>
              )}
            </span>
            <span className={cn("max-w-[45%] text-right text-sm font-semibold", NOTE_TONES[tone])}>
              {note}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
