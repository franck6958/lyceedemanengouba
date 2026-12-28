import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, type LucideIcon, MessagesSquare } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import type { HolidayPeriod } from "@/lib/holidays";
import { mentionForAverage } from "@/lib/mentions";
import {
  getAnnouncements,
  getChildSummary,
  type StudentInClass,
} from "@/lib/portal";
import { type LessonView, nextLessonDay } from "@/lib/timetable";
import { cn } from "@/lib/utils";
import { toLocale } from "@/i18n/routing";

/** Date, greeting and the way to the messages. */
export async function HomeHeader({
  name,
  detail,
  action,
}: {
  name: string;
  detail?: string;
  /** Label of the button to the messages; "Write to the school" by default. */
  action?: string;
}) {
  const [t, format] = await Promise.all([
    getTranslations("dashboard"),
    getFormatter(),
  ]);

  return (
    <section className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {format.dateTime(new Date(), {
            dateStyle: "full",
            timeZone: "Africa/Douala",
          })}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          {t("welcome", { name })}
        </h1>
        {detail && (
          <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
        )}
      </div>
      <Button asChild>
        <Link href="/messages">
          <LinkPending>
            <MessagesSquare className="size-4" />
          </LinkPending>
          {action ?? t("home.write")}
        </Link>
      </Button>
    </section>
  );
}

export function SectionTitle({
  title,
  href,
  link,
}: {
  title: string;
  href?: string;
  link?: string | null;
}) {
  return (
    <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {href && link && (
        <Link
          href={href}
          className="text-sm font-semibold text-brand-ink hover:underline"
        >
          {link}
        </Link>
      )}
    </div>
  );
}

export type Tone = "good" | "warning" | "bad" | "neutral";

export const NOTE_TONES: Record<Tone, string> = {
  good: "text-success",
  warning: "text-warning",
  bad: "text-destructive",
  neutral: "text-muted-foreground",
};

type FiguresProps = {
  student: StudentInClass;
  /** Tells the detail pages which child to open; empty for a pupil. */
  query: string;
  /** The reader is the pupil. */
  own?: boolean;
};

/** Average, absences, fees and lessons; each opens its detail. Pupils do not
 *  see the fees: those are for their parents. */
export function StudentFigures({
  className,
  ...props
}: FiguresProps & { className?: string }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3",
        props.own
          ? "lg:grid-cols-3 max-lg:[&>:last-child]:col-span-2"
          : "lg:grid-cols-4",
        className
      )}
    >
      <Suspense
        fallback={Array.from({ length: props.own ? 3 : 4 }, (_, n) => (
          <Skeleton key={n} className="h-28 rounded-xl" />
        ))}
      >
        <Figures {...props} />
      </Suspense>
    </div>
  );
}

/** The figures of a pupil, in words; `own` when the reader is the pupil. */
export async function getFigures(student: StudentInClass, own = false) {
  const [t, format, locale, summary] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getLocale(),
    getChildSummary(student),
  ]);

  const average = summary?.average ?? null;
  const days = summary?.absences ?? 0;
  const hours = summary?.absenceHours ?? 0;
  const unjustified = summary?.unjustified ?? 0;
  const owes = !!summary && summary.balance > 0;

  const figures: {
    key: "results" | "attendance" | "fees" | "timetable";
    icon: string;
    value: string;
    note: string;
    tone: Tone;
  }[] = [
    {
      key: "results",
      icon: "grades",
      value:
        average === null
          ? "—"
          : `${format.number(average, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })} / 20`,
      note:
        mentionForAverage(average, toLocale(locale)) ??
        t("noGrades"),
      tone: average === null ? "neutral" : average >= 10 ? "good" : "bad",
    },
    {
      key: "attendance",
      icon: "discipline",
      // Days come from the roll call, hours from the report card.
      value:
        days === 0 && hours > 0
          ? t("hours", { hours })
          : t("days", { count: days }),
      note:
        unjustified > 0
          ? t("unjustified", { count: unjustified })
          : days === 0 && hours === 0
            ? t("noAbsence")
            : days > 0
              ? t("allJustified")
              : t("onReportCard"),
      tone:
        unjustified > 0
          ? "bad"
          : hours > 0 && days === 0
            ? "neutral"
            : "good",
    },
    {
      key: "fees",
      icon: "fees",
      value: owes
        ? `${format.number(summary.balance)} FCFA`
        : summary && summary.totalDue > 0
          ? t("paid")
          : "—",
      note: owes
        ? t("toPay")
        : summary && summary.totalDue > 0
          ? t("nothingToPay")
          : t("noFees"),
      tone: owes ? "warning" : summary?.totalDue ? "good" : "neutral",
    },
    {
      key: "timetable",
      icon: "timetable",
      value: t(own ? "myWeek" : "week"),
      note: t("seeLessons"),
      tone: "neutral",
    },
  ];

  const shown = own ? figures.filter((f) => f.key !== "fees") : figures;
  return shown.map(({ icon, ...figure }) => ({
    ...figure,
    icon: navIcon(icon),
    label: t(figure.key),
    extra:
      figure.key === "attendance" && days > 0 && hours > 0
        ? t("hoursOnReportCard", { hours })
        : undefined,
  }));
}

async function Figures({ student, query, own }: FiguresProps) {
  const figures = await getFigures(student, own);
  return figures.map(({ key, ...figure }) => (
    <HomeTile
      key={key}
      href={`/me/${key}${query}`}
      {...figure}
      standalone={own}
    />
  ));
}

/** One figure with a plain-word comment; the whole tile opens the detail. */
export function HomeTile({
  href,
  icon: Icon,
  label,
  value,
  note,
  tone,
  extra,
  standalone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  value: string;
  note: string;
  tone: Tone;
  extra?: string;
  /** On the page itself rather than inside a card. */
  standalone?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-w-0 flex-col rounded-xl border p-3 transition-colors hover:border-primary/65 hover:bg-brand-soft sm:p-4",
        standalone ? "bg-card shadow-sm" : "bg-background/60"
      )}
    >
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <LinkPending>
          <Icon aria-hidden className="size-4 shrink-0 text-brand-ink" />
        </LinkPending>
        <span className="min-w-0 flex-1">{label}</span>
        <ChevronRight
          aria-hidden
          className="hidden size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 sm:block"
        />
      </span>
      <span className="mt-2 font-bold tracking-tight sm:text-lg">{value}</span>
      <span className={cn("text-xs font-medium", NOTE_TONES[tone])}>{note}</span>
      {extra && <span className="text-xs text-muted-foreground">{extra}</span>}
    </Link>
  );
}

type HomeLesson = LessonView & {
  title: string;
  details: (string | null)[];
};

/** Today's lessons, or the next day's once today's are over. */
export async function NextLessons<T extends HomeLesson>({
  lessons,
  holidays,
  href,
  action,
}: {
  lessons: T[];
  holidays: HolidayPeriod[];
  href: string;
  /** Shown beside each of today's lessons. */
  action?: (lesson: T) => React.ReactNode;
}) {
  const [t, format] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
  ]);
  const next = nextLessonDay(lessons, new Date(), holidays);

  const title = !next
    ? t("lessonsTitle")
    : next.inDays === 0
      ? t("lessonsToday")
      : next.inDays === 1
        ? t("lessonsTomorrow")
        : t("lessonsOn", {
            day: format.dateTime(next.date, {
              weekday: "long",
              // A weekday alone would be taken for the coming one.
              ...(next.inDays >= 7 && { day: "numeric", month: "long" }),
              timeZone: "UTC",
            }),
          });

  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={title}
        href={href}
        link={next ? t("lessonsLink") : null}
      />
      {!next ? (
        <PortalEmpty message={t("lessonsEmpty")} />
      ) : (
        <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {next.lessons.map((lesson) => {
            const details = lesson.details.filter(Boolean);
            return (
              <li
                key={lesson.id}
                className={cn(
                  "flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 sm:px-5",
                  lesson.state === "now" && "bg-brand-soft"
                )}
              >
                <span className="w-24 shrink-0 text-sm tabular-nums text-muted-foreground">
                  {lesson.startTime} – {lesson.endTime}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-sm font-bold",
                      lesson.state === "past" && "text-muted-foreground"
                    )}
                  >
                    {lesson.title}
                  </span>
                  {details.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {details.join(" · ")}
                    </span>
                  )}
                </span>
                {lesson.state !== "next" && (
                  <span
                    className={cn(
                      "shrink-0 text-xs font-semibold",
                      lesson.state === "now"
                        ? "text-brand-ink"
                        : "text-muted-foreground"
                    )}
                  >
                    {t(lesson.state === "now" ? "lessonNow" : "lessonPast")}
                  </span>
                )}
                {next.inDays === 0 && action && (
                  // On a line of its own on phones, where the row is narrow.
                  <span className="flex w-full justify-end empty:hidden sm:w-auto">
                    {action(lesson)}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export async function LatestAnnouncements({
  profile,
  href,
  take = 4,
}: {
  profile: SessionProfile;
  href: string;
  take?: number;
}) {
  const [t, format, items] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getAnnouncements(profile, take),
  ]);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={t("newsTitle")}
        href={href}
        link={items.length > 0 ? t("latestLink") : null}
      />
      {items.length === 0 ? (
        <PortalEmpty message={t("newsEmpty")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {items.map((a) => (
            <li key={a.id}>
              <Link
                href={href}
                className="block px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <span className="block text-sm font-bold">{a.title}</span>
                <span className="line-clamp-2 text-sm text-muted-foreground">
                  {a.body}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {format.dateTime(a.createdAt, {
                    dateStyle: "medium",
                    timeZone: "Africa/Douala",
                  })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
