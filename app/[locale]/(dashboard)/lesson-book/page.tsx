import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  CalendarOff,
  ChevronRight,
  CircleCheck,
  NotebookText,
  Plus,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { LessonCard } from "@/components/lesson-entry";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import { requireRole, type SessionProfile } from "@/lib/auth/session";
import { holidayOn } from "@/lib/holidays";
import {
  getLessonEntries,
  getTeachingPairs,
  LESSON_BOOK_ROLES,
} from "@/lib/lesson-book";
import {
  addDays,
  countAwaitingVisa,
  getAgenda,
  getLateSessions,
  getPendingCorrections,
  getVisaFilters,
  getVisaQueue,
  isDay,
  VISA_PAGE,
} from "@/lib/lesson-sessions";
import { prisma } from "@/lib/prisma";
import { DayAgenda, LateBanner, WeekAgenda } from "./agenda";
import { BookTabs, FilterSelect, PeriodNav } from "./book-nav";
import { StateBadge, STATES } from "./state-badge";
import { Visas } from "./visas";

const PATH = "/lesson-book";
type Search = Record<string, string | undefined>;

/** Monday to Sunday around a day. */
function weekOf(date: string) {
  const from = addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
  return { from, to: addDays(from, 6) };
}

/** What was taught: teachers write and sign, the discipline office stamps. */
export default async function LessonBookPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [search, t] = await Promise.all([
    searchParams,
    getTranslations("lessonBook"),
  ]);
  const { role, staffId } = profile;
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            role === "enseignant"
              ? "subtitleTeacher"
              : role === "censeur"
                ? "subtitleCenseur"
                : "subtitleStaff",
          )}
        </p>
      </section>
      {role !== "enseignant" ? (
        <StaffBook profile={profile} search={search} />
      ) : staffId ? (
        <TeacherBook profile={{ ...profile, staffId }} search={search} />
      ) : (
        <EmptyState
          icon={NotebookText}
          title={t("emptyTitle")}
          text={t("noAssignment")}
        />
      )}
    </div>
  );
}

async function TeacherBook({
  profile,
  search,
}: {
  profile: SessionProfile & { staffId: string };
  search: Search;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("lessonBook"),
    getFormatter(),
    getLocale(),
  ]);
  const today = schoolToday();
  const date = isDay(search.date) ? search.date : today;
  const isWeek = search.view === "week";
  const { from, to } = isWeek ? weekOf(date) : { from: date, to: date };
  const [agenda, late, pairs] = await Promise.all([
    getAgenda(profile, locale, from, to),
    getLateSessions(profile, locale),
    getTeachingPairs(profile.staffId, locale),
  ]);
  const classes = [...new Map(pairs.map((p) => [p.classId, p.className]))].map(
    ([id, name]) => ({ id, name }),
  );
  const items = agenda.items.filter(
    (i) => !isWeek || !search.class || i.classId === search.class,
  );
  const day = (value: string, long = false) =>
    format.dateTime(new Date(value), {
      ...(long ? { weekday: "long" as const } : {}),
      day: "numeric",
      month: long ? "long" : "short",
      timeZone: "UTC",
    });
  const go = (value: string) =>
    `${PATH}?${new URLSearchParams({
      ...(isWeek ? { view: "week" } : {}),
      date: value,
      ...(isWeek && search.class ? { class: search.class } : {}),
    })}`;
  const step = isWeek ? 7 : 1;
  const holiday = holidayOn(agenda.holidays, date);

  return (
    <>
      <LateBanner items={late} />
      <BookTabs
        tabs={[
          {
            href: `${PATH}?date=${date}`,
            label: t("viewDay"),
            active: !isWeek,
          },
          {
            href: `${PATH}?view=week&date=${date}`,
            label: t("viewWeek"),
            active: isWeek,
          },
        ]}
      />
      <div className="flex flex-wrap items-center gap-3">
        <PeriodNav
          label={
            isWeek
              ? t("week", { start: day(from), end: day(to) })
              : day(date, true)
          }
          previous={go(addDays(date, -step))}
          next={go(addDays(date, step))}
          previousLabel={t(isWeek ? "previousWeek" : "previousDay")}
          nextLabel={t(isWeek ? "nextWeek" : "nextDay")}
        />
        {date !== today && (
          <Button asChild variant="ghost">
            <Link href={go(today)}>{t("today")}</Link>
          </Button>
        )}
        {isWeek && classes.length > 1 && (
          <FilterSelect
            path={PATH}
            params={{
              view: "week",
              date,
              ...(search.class ? { class: search.class } : {}),
            }}
            name="class"
            label={t("class")}
            all={t("allClasses")}
            options={classes}
          />
        )}
        {pairs.length > 0 && (
          <Button asChild variant="outline" className="sm:ml-auto">
            <Link href={`${PATH}/new?date=${date}`}>
              <Plus />
              {t("offTimetable")}
            </Link>
          </Button>
        )}
      </div>

      {isWeek ? (
        <>
          <ul aria-label={t("summary")} className="flex flex-wrap gap-2">
            {STATES.map((state) => {
              const count = items.filter((i) => i.state === state).length;
              return count === 0 ? null : (
                <li key={state} className="flex items-center gap-1.5 text-sm">
                  <StateBadge state={state} />
                  <b className="tabular-nums">{count}</b>
                </li>
              );
            })}
          </ul>
          <WeekAgenda
            today={today}
            days={Array.from({ length: 7 }, (_, i) => addDays(from, i))
              .map((d) => ({
                date: d,
                holiday: holidayOn(agenda.holidays, d)?.name ?? null,
                items: items.filter((i) => i.date === d),
              }))
              // The weekend only when something happens on it.
              .filter((d, i) => i < 5 || d.items.length > 0)}
          />
        </>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarOff}
          title={holiday?.name ?? t("emptyDay")}
          text={t(pairs.length > 0 ? "emptyDayText" : "noAssignment")}
        />
      ) : (
        <DayAgenda items={items} />
      )}

      <details className="rounded-2xl border bg-card px-4 text-sm shadow-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          {t("legend")}
        </summary>
        <dl className="grid gap-3 pb-4 sm:grid-cols-2">
          {STATES.map((state) => (
            <div key={state} className="flex flex-col items-start gap-1">
              <dt>
                <StateBadge state={state} />
              </dt>
              <dd className="text-muted-foreground">
                {t(`stateHelp.${state}`)}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

async function StaffBook({
  profile,
  search,
}: {
  profile: SessionProfile;
  search: Search;
}) {
  const t = await getTranslations("lessonBook");
  // Only the discipline office stamps; the direction reads.
  if (profile.role !== "censeur")
    return <WeekBook profile={profile} search={search} />;

  const locale = await getLocale();
  const [awaiting, corrections] = await Promise.all([
    countAwaitingVisa(profile),
    getPendingCorrections(profile, locale),
  ]);
  const view =
    search.view === "week" || search.view === "corrections"
      ? search.view
      : "visas";
  return (
    <>
      <BookTabs
        tabs={[
          {
            href: PATH,
            label: t("viewVisas"),
            active: view === "visas",
            count: awaiting,
          },
          {
            href: `${PATH}?view=corrections`,
            label: t("viewCorrections"),
            active: view === "corrections",
            count: corrections.length,
          },
          {
            href: `${PATH}?view=week`,
            label: t("viewAll"),
            active: view === "week",
          },
        ]}
      />
      {view === "week" ? (
        <WeekBook profile={profile} search={search} />
      ) : view === "visas" ? (
        <VisaBook profile={profile} search={search} />
      ) : (
        <Corrections items={corrections} />
      )}
    </>
  );
}

async function VisaBook({
  profile,
  search,
}: {
  profile: SessionProfile;
  search: Search;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const names = ["classId", "subjectId", "staffId", "sequenceId"] as const;
  const params = Object.fromEntries(
    names.flatMap((n) => (search[n] ? [[n, search[n]]] : [])),
  );
  const [filters, queue] = await Promise.all([
    getVisaFilters(profile, locale),
    getVisaQueue(profile, locale, params),
  ]);
  const labels = {
    classId: ["class", "classes"],
    subjectId: ["subject", "allSubjects"],
    staffId: ["teacher", "allTeachers"],
    sequenceId: ["sequence", "allSequences"],
  } as const;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {names.map((n) => (
          <FilterSelect
            key={n}
            path={PATH}
            params={params}
            name={n}
            label={t(labels[n][0])}
            all={t(labels[n][1])}
            options={filters[n]}
          />
        ))}
      </div>
      {queue.total > VISA_PAGE && (
        <p className="text-sm text-muted-foreground">
          {t("visaPage", { shown: VISA_PAGE, total: queue.total })}
        </p>
      )}
      {queue.items.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          tone="bg-success/10 text-success"
          title={t("visaEmpty")}
          text={t("visaEmptyText")}
        />
      ) : (
        <Visas items={queue.items} />
      )}
    </>
  );
}

async function Corrections({
  items,
}: {
  items: Awaited<ReturnType<typeof getPendingCorrections>>;
}) {
  const [t, format] = await Promise.all([
    getTranslations("lessonBook"),
    getFormatter(),
  ]);
  if (items.length === 0)
    return (
      <EmptyState
        icon={CircleCheck}
        tone="bg-success/10 text-success"
        title={t("correctionsEmpty")}
        text={t("correctionsEmptyText")}
      />
    );
  return (
    <ul className="divide-y rounded-2xl border bg-card shadow-sm">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`${PATH}/${c.noteId}`}
            className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-brand-soft sm:px-5"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-bold wrap-anywhere">
                {c.className} · {c.subject}
              </span>
              <span className="block text-xs text-muted-foreground">
                {[
                  c.teacher,
                  format.dateTime(new Date(c.date), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="mt-1 block wrap-anywhere">
                {t("reasonIs", { reason: c.reason })}
              </span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Every signed lesson of a week, for the staff. */
async function WeekBook({
  profile,
  search,
}: {
  profile: SessionProfile;
  search: Search;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("lessonBook"),
    getFormatter(),
    getLocale(),
  ]);
  const today = schoolToday();
  const { from, to } = weekOf(isDay(search.week) ? search.week : today);
  const [entries, classes] = await Promise.all([
    getLessonEntries(profile, locale, from, to, search.class),
    prisma.class.findMany({
      where: {
        establishmentId: profile.establishmentId,
        schoolYear: { isCurrent: true },
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const params = {
    view: "week",
    week: from,
    ...(search.class ? { class: search.class } : {}),
  };
  const go = (week: string) =>
    `${PATH}?${new URLSearchParams({ ...params, week })}`;
  const day = (date: string) =>
    format.dateTime(new Date(date), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <PeriodNav
          label={t("week", { start: day(from), end: day(to) })}
          previous={go(addDays(from, -7))}
          next={go(addDays(from, 7))}
          previousLabel={t("previousWeek")}
          nextLabel={t("nextWeek")}
        />
        <FilterSelect
          path={PATH}
          params={params}
          name="class"
          label={t("class")}
          all={t("allClasses")}
          options={classes}
        />
      </div>
      {entries.length === 0 ? (
        <EmptyState
          icon={NotebookText}
          title={t("emptyTitle")}
          text={t("emptyStaff")}
        />
      ) : (
        [...new Set(entries.map((e) => e.date))].map((date) => (
          <section key={date} className="flex flex-col gap-2.5">
            <h2 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">
              {format.dateTime(new Date(date), {
                dateStyle: "full",
                timeZone: "UTC",
              })}
            </h2>
            <ul className="flex flex-col gap-3">
              {entries
                .filter((e) => e.date === date)
                .map((e) => (
                  <LessonCard key={e.id} entry={e} withClass>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <StateBadge state={e.status} />
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`${PATH}/${e.id}`}
                          aria-label={`${t("open")} : ${e.className} · ${e.subject}`}
                        >
                          {t("open")}
                        </Link>
                      </Button>
                    </div>
                  </LessonCard>
                ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
