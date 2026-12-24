import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, MessagesSquare } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { mentionForAverage } from "@/lib/mentions";
import { getChildSummary, type StudentInClass } from "@/lib/portal";
import { cn } from "@/lib/utils";

/** Date, greeting and the way to reach the school, on parents' and pupils' home. */
export async function HomeHeader({
  name,
  detail,
}: {
  name: string;
  detail?: string;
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
          {t("home.write")}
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

type Tone = "good" | "warning" | "bad" | "neutral";

const NOTE_TONES: Record<Tone, string> = {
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

/** Average, absences, fees and lessons; each opens its detail. */
export function StudentFigures({
  className,
  ...props
}: FiguresProps & { className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      <Suspense
        fallback={Array.from({ length: 4 }, (_, n) => (
          <Skeleton key={n} className="h-28 rounded-xl" />
        ))}
      >
        <Figures {...props} />
      </Suspense>
    </div>
  );
}

async function Figures({ student, query, own }: FiguresProps) {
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
        mentionForAverage(average, locale === "en" ? "en" : "fr") ??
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

  return figures.map(({ key, icon, value, note, tone }) => {
    const Icon = navIcon(icon);
    return (
      <Link
        key={key}
        href={`/me/${key}${query}`}
        className={cn(
          "group flex min-w-0 flex-col rounded-xl border p-3 transition-colors hover:border-primary/65 hover:bg-brand-soft sm:p-4",
          // A parent's tiles sit inside the child's card; a pupil's stand alone.
          own ? "bg-card shadow-sm" : "bg-background/60"
        )}
      >
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <LinkPending>
            <Icon aria-hidden className="size-4 shrink-0 text-brand-ink" />
          </LinkPending>
          <span className="min-w-0 flex-1">{t(key)}</span>
          <ChevronRight
            aria-hidden
            className="hidden size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block"
          />
        </span>
        <span className="mt-2 font-bold tracking-tight sm:text-lg">
          {value}
        </span>
        <span className={cn("text-xs font-medium", NOTE_TONES[tone])}>
          {note}
        </span>
        {key === "attendance" && days > 0 && hours > 0 && (
          <span className="text-xs text-muted-foreground">
            {t("hoursOnReportCard", { hours })}
          </span>
        )}
      </Link>
    );
  });
}
