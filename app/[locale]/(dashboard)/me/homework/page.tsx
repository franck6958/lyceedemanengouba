import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CircleCheck } from "lucide-react";
import { PagedList } from "@/components/paged-list";
import { PortalEmpty } from "@/components/portal-empty";
import { PortalHeader } from "@/components/portal-header";
import { schoolDay, schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getClassLessons, getHomeworkDue } from "@/lib/lesson-book/portal";
import { resolvePortalContext } from "@/lib/portal";
import { LessonHistory } from "./lesson-history";

const MAX_LESSONS = 30;
const HOMEWORK_PER_PAGE = 6;

/** The lesson book of the class: work to do first, then the latest lessons. */
export default async function HomeworkPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, tPortal, format, locale, { students, active }] = await Promise.all([
    getTranslations("lessonBook"),
    getTranslations("portal"),
    getFormatter(),
    getLocale(),
    resolvePortalContext(profile, child),
  ]);
  if (!active) return <PortalEmpty message={tPortal("noChildren")} />;

  const [homework, lessons] = active.classId
    ? await Promise.all([
        getHomeworkDue([active.classId], locale),
        getClassLessons(active.classId, locale, MAX_LESSONS),
      ])
    : [[], []];
  const today = schoolToday();
  // Noon, so that adding a day never lands on the wrong side of midnight.
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = schoolDay(next);
  const day = (date: string) =>
    date === today
      ? t("today")
      : date === tomorrow
        ? t("tomorrow")
        : format.dateTime(new Date(date), {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          });
  const days = Object.fromEntries(lessons.map((l) => [l.date, day(l.date)]));

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader title={t("title")} students={students} active={active} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold tracking-tight">{t("toDo")}</h2>
        {homework.length === 0 ? (
          <p className="flex items-center gap-3 rounded-2xl bg-success/10 px-5 py-4 text-sm font-medium">
            <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
            {t("nothingToDo")}
          </p>
        ) : (
          <PagedList
            // Another child starts again at the first page.
            key={active.id}
            label={t("toDo")}
            pageSize={HOMEWORK_PER_PAGE}
            className="grid gap-3 lg:grid-cols-2"
            items={homework.map((h) => (
              <li
                key={h.id}
                className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5"
              >
                <p className="text-sm font-semibold text-brand-ink first-letter:uppercase">
                  {day(h.dueDate!)}
                </p>
                <p className="mt-0.5 font-bold">{h.subject}</p>
                <p className="mt-1.5 text-sm whitespace-pre-line wrap-anywhere">
                  {h.homework}
                </p>
              </li>
            ))}
          />
        )}
      </section>

      <section className="flex flex-col gap-5">
        <h2 className="text-lg font-bold tracking-tight">{t("lessons")}</h2>
        {lessons.length === 0 ? (
          <p className="rounded-2xl border bg-card px-5 py-4 text-sm text-muted-foreground shadow-sm">
            {t("noLessons")}
          </p>
        ) : (
          <LessonHistory
            key={active.id}
            lessons={lessons}
            days={days}
            label={t("lessons")}
          />
        )}
      </section>
    </div>
  );
}
