import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  Bell,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  FileCheck,
  FileText,
  type LucideIcon,
  Mail,
  Megaphone,
  Trophy,
  Wallet,
} from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getInbox } from "@/lib/notifications/inbox";
import { mainText } from "@/lib/notifications/text";
import { cn } from "@/lib/utils";
import { MarkRead } from "./mark-read";

type Item = Awaited<ReturnType<typeof getInbox>>[number];

const TIME_ZONE = "Africa/Douala";
const DAY_MS = 86_400_000;

/** What parents receive; the rest is for the staff. */
const LOOKS: Partial<Record<Item["event"], { icon: LucideIcon; tone: string }>> = {
  absence_recorded: {
    icon: CircleX,
    tone: "bg-destructive/10 text-destructive",
  },
  presence_recorded: { icon: CircleCheck, tone: "chip-mint" },
  results_published: { icon: FileText, tone: "chip-lavender" },
  exam_sent: { icon: FileCheck, tone: "chip-aqua" },
  honour_roll: { icon: Trophy, tone: "bg-gold/10 text-gold" },
  fee_payment_recorded: { icon: Wallet, tone: "chip-mint" },
  family_notice: { icon: Mail, tone: "chip-periwinkle" },
  fee_due_reminder: { icon: Clock, tone: "bg-warning/10 text-warning" },
  announcement_published: { icon: Megaphone, tone: "chip-periwinkle" },
};

/**
 * Subjects read "Bulletin disponible — Child (Trimestre 1)" or "Annonce : Title".
 * Splitting them puts the child or the title first, and the rest around it.
 */
function subjectParts({ event, subject }: Item) {
  const [, kind, rest] = subject?.match(/^(.+?)(?: — | ?: )(.+)$/) ?? [];
  if (!kind) return { kind: null, title: subject, period: null };
  const [, title, period] =
    (event !== "announcement_published" && rest.match(/^(.+) \(([^()]+)\)$/)) ||
    [];
  return { kind, title: title ?? rest, period: period ?? null };
}

/** Average and rank written in a report card message; null if not found. */
function resultFigures({ event, body }: Item) {
  if (event !== "results_published") return null;
  const found = body.match(/: (\d+(?:\.\d+)?|-)\/20 — \S+ ?: (\d+\/\d+|-)/);
  if (!found) return null;
  return {
    average: found[1] === "-" ? null : Number(found[1]),
    rank: found[2] === "-" ? null : found[2],
  };
}

/** Calendar day at the school, as "2026-12-24". */
function schoolDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
}

export default async function NotificationsPage() {
  const profile = await requireRole("parent");
  const [t, format, locale, items] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale(),
    getInbox(profile),
  ]);
  const unread = items.filter((n) => !n.readAt).length;

  const time = new Intl.DateTimeFormat(locale, {
    timeStyle: "short",
    timeZone: TIME_ZONE,
  });
  const longDay = new Intl.DateTimeFormat(locale, {
    dateStyle: "full",
    timeZone: "UTC",
  });
  const relativeDay = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const today = Date.parse(schoolDay(new Date()));
  const dayTitle = (day: string) => {
    const ago = (today - Date.parse(day)) / DAY_MS;
    return ago <= 1
      ? relativeDay.format(-ago, "day")
      : longDay.format(new Date(day));
  };

  const days = new Map<string, Item[]>();
  for (const item of items) {
    const day = schoolDay(item.createdAt);
    days.set(day, [...(days.get(day) ?? []), item]);
  }

  /** Where the parent can read more about a notification. */
  const detailOf = ({ event, studentId, href }: Item) => {
    if (event === "announcement_published") {
      return { href: "/me/announcements", label: t("nav.schoolAnnouncements") };
    }
    if (!studentId) return null;
    const query = `?child=${studentId}`;
    switch (event) {
      case "results_published":
        return {
          href: `/me/results${query}`,
          label: t("notifications.openReportCard"),
        };
      case "exam_sent":
        return {
          href: href ?? `/me/exams${query}`,
          label: t("exams.open"),
        };
      case "honour_roll":
        return {
          href: `/me/honour-roll${query}`,
          label: t("honourCertificates.title"),
        };
      case "absence_recorded":
        return {
          href: `/me/attendance${query}`,
          label: t("portal.children.attendance"),
        };
      case "fee_payment_recorded":
      case "fee_due_reminder":
        return { href: `/me/fees${query}`, label: t("portal.children.fees") };
      default:
        return null;
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("notifications.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("notifications.subtitle")}
          </p>
        </div>
        {unread > 0 && (
          <Badge className="bg-card px-3 py-1">
            {t("notifications.unread", { count: unread })}
          </Badge>
        )}
      </section>

      {items.length === 0 ? (
        <Card className="items-center gap-4 px-6 py-14 text-center text-sm text-muted-foreground">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-2xl chip-lavender"
          >
            <Bell className="size-7" />
          </span>
          {t("notifications.empty")}
        </Card>
      ) : (
        [...days].map(([day, dayItems]) => (
          <section key={day} className="flex flex-col gap-3">
            <h2 className="text-sm font-bold tracking-tight first-letter:uppercase">
              {dayTitle(day)}
            </h2>
            <ul className="flex flex-col gap-3">
              {dayItems.map((n) => {
                const { icon: Icon, tone } = LOOKS[n.event] ?? {
                  icon: Megaphone,
                  tone: "chip-periwinkle",
                };
                const { kind, title, period } = subjectParts(n);
                const figures = resultFigures(n);
                const detail = detailOf(n);
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "flex gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:gap-4 sm:p-5",
                      !n.readAt && "border-primary/65"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-2xl",
                        tone
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                          <p className="min-w-0 font-medium">{kind}</p>
                          <p className="flex shrink-0 items-center gap-2">
                            <time dateTime={n.createdAt.toISOString()}>
                              {time.format(n.createdAt)}
                            </time>
                            {!n.readAt && (
                              <span className="size-2 rounded-full bg-primary">
                                <span className="sr-only">
                                  {t("notifications.new")}
                                </span>
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="min-w-0 font-bold tracking-tight break-words sm:text-lg">
                            {title}
                          </h3>
                          {period && <Badge>{period}</Badge>}
                        </div>
                        {!figures && (
                          <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">
                            {mainText(n)}
                          </p>
                        )}
                      </div>
                      {(figures || detail) && (
                        <div className="flex flex-wrap items-end justify-between gap-3">
                          {figures && (
                            <dl className="flex gap-6">
                              <div>
                                <dt className="text-xs text-muted-foreground">
                                  {t("portal.results.average")}
                                </dt>
                                <dd
                                  className={cn(
                                    "text-lg font-bold tracking-tight tabular-nums",
                                    figures.average !== null &&
                                      (figures.average >= 10
                                        ? "text-success"
                                        : "text-destructive")
                                  )}
                                >
                                  {figures.average === null
                                    ? "—"
                                    : `${format.number(figures.average, {
                                        minimumFractionDigits: 2,
                                      })} / 20`}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs text-muted-foreground">
                                  {t("portal.results.rank")}
                                </dt>
                                <dd className="text-lg font-bold tracking-tight tabular-nums">
                                  {figures.rank?.replace("/", " / ") ?? "—"}
                                </dd>
                              </div>
                            </dl>
                          )}
                          {detail && (
                            <Button asChild variant="outline" size="sm">
                              <Link href={detail.href}>
                                {detail.label}
                                <LinkPending>
                                  <ChevronRight aria-hidden className="size-4" />
                                </LinkPending>
                              </Link>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {unread > 0 && <MarkRead upTo={items[0].createdAt.toISOString()} />}
    </div>
  );
}
