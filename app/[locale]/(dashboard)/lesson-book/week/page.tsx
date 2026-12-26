import { CalendarOff, ChevronLeft, ChevronRight, ListFilter } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { BookFilters } from "@/components/lesson-book/filters";
import { StateBadge } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { dayOf, filtersOf, hrefOf } from "@/lib/lesson-book/page";
import { getFilterOptions, getSessions } from "@/lib/lesson-book/queries";
import { addDays, LESSON_BOOK_ROLES, mondayOf } from "@/lib/lesson-book/rules";
import { cn } from "@/lib/utils";

export default async function WeekPage({
  searchParams,
}: PageProps<"/[locale]/lesson-book/week">) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [query, t, locale, format] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
    getLocale(),
    getFormatter(),
  ]);
  const filters = filtersOf(query);
  const teacher = profile.role === "enseignant";
  const monday = mondayOf(dayOf(query.date));
  const saturday = addDays(monday, 5);
  // A whole school does not fit on a page.
  const chosen = teacher || !!filters.classId || !!filters.staffId;
  const [rows, options] = await Promise.all([
    chosen
      ? getSessions(profile, locale, { from: monday, to: addDays(monday, 6) }, filters)
      : [],
    getFilterOptions(profile, locale),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter(
    (d, i) => i < 5 || rows.some((r) => r.date === d)
  );
  const link = (date: string) => {
    const next = new URLSearchParams({ date });
    for (const key of ["class", "subject", "teacher"]) {
      const v = query[key];
      if (typeof v === "string" && v) next.set(key, v);
    }
    return `/lesson-book/week?${next}`;
  };
  const short = (date: string) =>
    format.dateTime(new Date(date), {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  return (
    <>
      <div className="flex items-center gap-2">
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={link(addDays(monday, -7))} aria-label={t("previousWeek")}>
            <ChevronLeft />
          </Link>
        </Button>
        <h2 className="flex-1 text-center text-lg font-bold sm:flex-none sm:px-2">
          {t("week", { start: short(monday), end: short(saturday) })}
        </h2>
        <Button asChild variant="outline" size="icon" className="size-11">
          <Link href={link(addDays(monday, 7))} aria-label={t("nextWeek")}>
            <ChevronRight />
          </Link>
        </Button>
      </div>
      <BookFilters
        classes={options.classes}
        subjects={options.subjects}
        pairs={options.pairs}
        teachers={teacher ? undefined : options.teachers}
        needsClass={!teacher}
      />
      {!chosen ? (
        <EmptyState
          icon={ListFilter}
          title={t("chooseClassTitle")}
          text={t("chooseClass")}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarOff}
          title={t("emptyTitle")}
          text={t("emptyWeek")}
        />
      ) : (
        <div
          className={cn(
            "grid gap-4 lg:gap-3",
            days.length > 5 ? "lg:grid-cols-3 2xl:grid-cols-7" : "lg:grid-cols-5"
          )}
        >
          {days.map((d) => (
            <section key={d} className="min-w-0">
              <h3 className="mb-2 text-sm font-bold text-muted-foreground first-letter:uppercase">
                {format.dateTime(new Date(d), {
                  weekday: "long",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </h3>
              <ul className="flex flex-col gap-2">
                {rows
                  .filter((r) => r.date === d)
                  .map((r) => {
                    const content = (
                      <>
                        <span className="text-sm font-semibold tabular-nums">
                          {r.startTime || "—"}
                          {r.endTime && ` – ${r.endTime}`}
                        </span>
                        <span className="font-bold break-words">
                          {filters.classId ? "" : `${r.className} · `}
                          {r.subject}
                        </span>
                        {!teacher && (
                          <span className="text-sm text-muted-foreground">
                            {r.teacher ?? t("noTeacher")}
                          </span>
                        )}
                        {(r.title || r.lesson) && (
                          <span className="line-clamp-3 text-sm break-words">
                            {r.title ?? r.lesson}
                          </span>
                        )}
                        <span className="mt-1">
                          <StateBadge state={r.state} />
                        </span>
                      </>
                    );
                    const look =
                      "flex flex-col gap-0.5 rounded-2xl border bg-card shadow-sm p-3";
                    return (
                      <li key={`${r.key}:${r.startTime}`}>
                        {r.noteId || r.own ? (
                          <Link href={hrefOf(r)} className={`${look} hover:bg-brand-soft`}>
                            {content}
                          </Link>
                        ) : (
                          <div className={look}>{content}</div>
                        )}
                      </li>
                    );
                  })}
              </ul>
              {!rows.some((r) => r.date === d) && (
                <p className="text-muted-foreground">{t("nothing")}</p>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
