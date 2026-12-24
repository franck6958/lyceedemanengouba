import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { BellRing, ChevronRight, MessagesSquare } from "lucide-react";
import { ChildAvatar } from "@/components/child-links";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { mentionForAverage } from "@/lib/mentions";
import { getInbox } from "@/lib/notifications/inbox";
import {
  type Child,
  getChildren,
  getChildSummary,
  getPortalGuardian,
} from "@/lib/portal";
import { cn } from "@/lib/utils";

/**
 * Parents' home: how each child is doing, then what the school sent. Every
 * figure opens its detail for that child, so there is nothing to select.
 */
export async function ParentDashboard({ profile }: { profile: SessionProfile }) {
  const [t, format, guardian, children] = await Promise.all([
    getTranslations("dashboard"),
    getFormatter(),
    getPortalGuardian(profile),
    getChildren(profile),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {format.dateTime(new Date(), {
              dateStyle: "full",
              timeZone: "Africa/Douala",
            })}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {t("welcome", {
              name: guardian
                ? `${guardian.firstName} ${guardian.lastName}`
                : (profile.email ?? ""),
            })}
          </h1>
        </div>
        <Button asChild>
          <Link href="/messages">
            <LinkPending>
              <MessagesSquare className="size-4" />
            </LinkPending>
            {t("parent.write")}
          </Link>
        </Button>
      </section>

      <section className="flex flex-col gap-4">
        <SectionTitle
          title={t("parent.childrenTitle")}
          href="/me/children"
          link={children.length > 0 ? t("parent.childrenLink") : null}
        />
        {children.length === 0 ? (
          <PortalEmpty message={t("parent.noChildren")} />
        ) : (
          children.map((child, i) => (
            <article
              key={child.id}
              className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 xl:flex-row xl:items-center xl:gap-6"
            >
              <div className="flex items-center gap-3 xl:w-52 xl:shrink-0">
                <ChildAvatar child={child} tone={i} />
                <div className="min-w-0">
                  <h3 className="font-bold tracking-tight">
                    {child.lastName} {child.firstName}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {child.class?.name ?? t("parent.notEnrolled")}
                  </p>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
                <Suspense
                  fallback={Array.from({ length: 4 }, (_, n) => (
                    <Skeleton key={n} className="h-28 rounded-xl" />
                  ))}
                >
                  <ChildFigures child={child} />
                </Suspense>
              </div>
            </article>
          ))
        )}
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr] lg:gap-6">
        <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
          <LatestNotifications profile={profile} />
        </Suspense>
        <SchoolLinks />
      </div>
    </div>
  );
}

function SectionTitle({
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

async function ChildFigures({ child }: { child: Child }) {
  const [t, format, locale, summary] = await Promise.all([
    getTranslations("dashboard.parent"),
    getFormatter(),
    getLocale(),
    getChildSummary(child),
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
      value: t("week"),
      note: t("seeLessons"),
      tone: "neutral",
    },
  ];

  return figures.map(({ key, icon, value, note, tone }) => {
    const Icon = navIcon(icon);
    return (
      <Link
        key={key}
        href={`/me/${key}?child=${child.id}`}
        className="group flex min-w-0 flex-col rounded-xl border bg-background/60 p-3 transition-colors hover:border-primary/65 hover:bg-brand-soft sm:p-4"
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

async function LatestNotifications({ profile }: { profile: SessionProfile }) {
  const [t, format, items] = await Promise.all([
    getTranslations("dashboard.parent"),
    getFormatter(),
    getInbox(profile, 4),
  ]);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={t("latestTitle")}
        href="/me/notifications"
        link={items.length > 0 ? t("latestLink") : null}
      />
      {items.length === 0 ? (
        <PortalEmpty message={t("latestEmpty")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {items.map((n) => (
            <li key={n.id}>
              <Link
                href="/me/notifications"
                className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    n.readAt ? "bg-border" : "bg-primary"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn("block text-sm", !n.readAt && "font-bold")}
                  >
                    {n.subject}
                    {!n.readAt && <span className="sr-only"> ({t("new")})</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format.dateTime(n.createdAt, {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Africa/Douala",
                    })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function SchoolLinks() {
  const t = await getTranslations();
  const Announcements = navIcon("announcements");
  const links = [
    {
      href: "/me/announcements",
      Icon: Announcements,
      title: t("nav.schoolAnnouncements"),
      text: t("nav.desc.schoolAnnouncements"),
    },
    {
      href: "/account",
      Icon: BellRing,
      title: t("dashboard.parent.alerts"),
      text: t("dashboard.parent.alertsText"),
    },
  ];
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle title={t("dashboard.parent.schoolTitle")} />
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {links.map(({ href, Icon, title, text }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
            >
              <LinkPending>
                <Icon aria-hidden className="size-5 shrink-0 text-brand-ink" />
              </LinkPending>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{title}</span>
                <span className="block text-xs text-muted-foreground">
                  {text}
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
    </section>
  );
}
