import { getLocale, getTranslations } from "next-intl/server";
import {
  Bell,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  FileText,
  type LucideIcon,
  Megaphone,
  Wallet,
} from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getInbox } from "@/lib/notifications/inbox";
import { cn } from "@/lib/utils";
import { MarkRead } from "./mark-read";

type Item = Awaited<ReturnType<typeof getInbox>>[number];

const TIME_ZONE = "Africa/Douala";
const DAY_MS = 86_400_000;

const LOOKS: Record<Item["event"], { icon: LucideIcon; tone: string }> = {
  absence_recorded: {
    icon: CircleX,
    tone: "bg-destructive/10 text-destructive",
  },
  presence_recorded: { icon: CircleCheck, tone: "chip-mint" },
  results_published: { icon: FileText, tone: "chip-lavender" },
  fee_payment_recorded: { icon: Wallet, tone: "chip-mint" },
  fee_due_reminder: { icon: Clock, tone: "bg-warning/10 text-warning" },
  announcement_published: { icon: Megaphone, tone: "chip-periwinkle" },
};

/** Greeting and signature suit an e-mail; the list only shows the message. */
function mainText({ event, body }: Item): string {
  // Announcements are sent as written, with nothing around them.
  if (event === "announcement_published") return body;
  const paragraphs = body.split("\n\n");
  return paragraphs.length > 2 ? paragraphs.slice(1, -1).join("\n\n") : body;
}

/** Calendar day at the school, as "2026-12-24". */
function schoolDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
}

export default async function NotificationsPage() {
  const profile = await requireRole("parent");
  const [t, locale, items] = await Promise.all([
    getTranslations(),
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
  const detailOf = ({ event, studentId }: Item) => {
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
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
              {dayItems.map((n) => {
                const { icon: Icon, tone } = LOOKS[n.event];
                const detail = detailOf(n);
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "flex gap-3 p-4 sm:gap-4 sm:px-6 sm:py-5",
                      !n.readAt && "bg-brand-soft/50"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl",
                        tone
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 text-sm font-bold break-words sm:text-base">
                          {n.subject}
                        </h3>
                        <span className="flex shrink-0 items-center gap-2 pt-0.5 text-xs text-muted-foreground">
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
                        </span>
                      </div>
                      <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">
                        {mainText(n)}
                      </p>
                      {detail && (
                        <Link
                          href={detail.href}
                          className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
                        >
                          {detail.label}
                          <LinkPending>
                            <ChevronRight aria-hidden className="size-4" />
                          </LinkPending>
                        </Link>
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
