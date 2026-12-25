import { useFormatter, useTranslations } from "next-intl";
import {
  Copy,
  MessageSquareWarning,
  Pencil,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AgendaItem } from "@/lib/lesson-sessions";
import { cn } from "@/lib/utils";
import { StateBadge } from "./state-badge";

/** Where a line is written or read. */
function hrefOf(i: AgendaItem) {
  if (i.session) return `/lesson-book/${i.session.id}`;
  const query = new URLSearchParams({
    class: i.classId,
    subject: i.subjectId,
    date: i.date,
    start: i.startTime ?? "",
    end: i.endTime ?? "",
  });
  return `/lesson-book/new?${query}`;
}

const useDay = () => {
  const format = useFormatter();
  return (date: string) =>
    format.dateTime(new Date(date), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
};

/** Sessions overdue: the oldest one is proposed first. */
export function LateBanner({ items }: { items: AgendaItem[] }) {
  const t = useTranslations("lessonBook");
  const day = useDay();
  if (items.length === 0) return null;
  const [first] = items;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
      <TriangleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
      <div className="min-w-48 flex-1">
        <p className="text-sm font-bold text-destructive">
          {t("lateCount", { count: items.length })}
        </p>
        <p className="text-sm">
          {first.className} · {first.subject}, {day(first.date)}{" "}
          {first.startTime}
        </p>
      </div>
      <Button asChild variant="outline" className="max-sm:w-full">
        <Link href={hrefOf(first)}>{t("fillThis")}</Link>
      </Button>
    </div>
  );
}

function Returned({ item }: { item: AgendaItem }) {
  const t = useTranslations("lessonBook");
  if (item.session?.returned == null) return null;
  return (
    <p className="mt-2 flex gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm wrap-anywhere">
      <MessageSquareWarning
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-warning"
      />
      <span>
        <b>{t("returnedBy")}</b> {item.session.returned}
      </span>
    </p>
  );
}

/** The lessons of one day, in order, with what is left to do. */
export function DayAgenda({ items }: { items: AgendaItem[] }) {
  const t = useTranslations("lessonBook");
  const day = useDay();
  return (
    <ul className="divide-y rounded-2xl border bg-card shadow-sm">
      {items.map((i) => {
        const name = `${i.className} · ${i.subject}`;
        const editable =
          i.state === "late" || i.state === "toFill" || i.state === "draft";
        return (
          <li
            key={i.key}
            className="grid gap-x-5 gap-y-2 p-4 sm:grid-cols-[6.5rem_1fr_auto] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:justify-start">
              <p className="text-sm font-bold tabular-nums">
                {i.startTime ? `${i.startTime} – ${i.endTime}` : t("noHours")}
              </p>
              <StateBadge state={i.state} />
            </div>
            <div className="min-w-0">
              <p className="font-bold wrap-anywhere">{name}</p>
              {i.room && (
                <p className="text-xs text-muted-foreground">
                  {t("room", { room: i.room })}
                </p>
              )}
              {i.session ? (
                <>
                  {i.session.title && (
                    <p className="mt-1 text-sm font-semibold wrap-anywhere">
                      {i.session.title}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground wrap-anywhere">
                    {i.session.lesson}
                  </p>
                  {i.session.homework && (
                    <p className="mt-2 text-sm wrap-anywhere">
                      <b>
                        {i.session.dueDate
                          ? t("dueOn", { date: day(i.session.dueDate) })
                          : t("homework")}
                      </b>{" "}
                      {i.session.homework}
                    </p>
                  )}
                  {i.session.correcting && (
                    <p className="mt-2 text-xs font-semibold text-warning">
                      {t("correctionWaiting")}
                    </p>
                  )}
                  <Returned item={i} />
                </>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    `empty.${i.state === "absent" ? "absent" : i.state === "upcoming" ? "upcoming" : "toFill"}`,
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:items-stretch">
              <Button
                asChild
                size="sm"
                variant={editable ? "default" : "outline"}
                className="max-sm:min-h-11 max-sm:flex-1"
              >
                <Link
                  href={hrefOf(i)}
                  aria-label={`${t(i.session ? (editable ? "complete" : "open") : "fill")} : ${name}`}
                >
                  {editable && <Pencil />}
                  {t(i.session ? (editable ? "complete" : "open") : "fill")}
                </Link>
              </Button>
              {i.session && (
                <Button
                  asChild
                  size="sm"
                  variant="ghost"
                  className="max-sm:min-h-11 max-sm:flex-1"
                >
                  <Link
                    href={`/lesson-book/new?copy=${i.session.id}`}
                    aria-label={`${t("duplicate")} : ${name}`}
                  >
                    <Copy />
                    {t("duplicate")}
                  </Link>
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Monday to Saturday side by side; one under the other on a phone. */
export function WeekAgenda({
  days,
  today,
}: {
  days: { date: string; holiday: string | null; items: AgendaItem[] }[];
  today: string;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  return (
    <div
      className="grid gap-3 lg:grid-cols-[repeat(var(--days),minmax(0,1fr))]"
      style={{ "--days": days.length } as React.CSSProperties}
    >
      {days.map(({ date, holiday, items }) => (
        <section key={date} className="flex min-w-0 flex-col gap-2">
          <h2
            className={cn(
              "text-sm font-bold first-letter:uppercase",
              date === today ? "text-brand-ink" : "text-muted-foreground",
            )}
          >
            <Link
              href={`/lesson-book?date=${date}`}
              className="hover:underline"
            >
              {format.dateTime(new Date(date), {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "UTC",
              })}
            </Link>
          </h2>
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
              {holiday ?? t("noLesson")}
            </p>
          ) : (
            items.map((i) => (
              <Link
                key={i.key}
                href={hrefOf(i)}
                className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3 text-sm shadow-sm transition-colors hover:bg-brand-soft"
              >
                <span className="text-xs text-muted-foreground tabular-nums">
                  {i.startTime ? `${i.startTime} – ${i.endTime}` : t("noHours")}
                </span>
                <span className="font-bold wrap-anywhere">
                  {i.className} · {i.subject}
                </span>
                {i.session && (
                  <span className="line-clamp-2 text-muted-foreground wrap-anywhere">
                    {i.session.title || i.session.lesson}
                  </span>
                )}
                <StateBadge state={i.state} />
              </Link>
            ))
          )}
        </section>
      ))}
    </div>
  );
}
