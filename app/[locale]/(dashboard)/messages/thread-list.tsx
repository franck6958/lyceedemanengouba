import { getFormatter, getTranslations } from "next-intl/server";
import { MessagesSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { TIME_ZONE, type ThreadListItem } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";
import { InitialsAvatar } from "./initials-avatar";

export async function ThreadList({ threads }: { threads: ThreadListItem[] }) {
  const [t, format] = await Promise.all([
    getTranslations("messages"),
    getFormatter(),
  ]);

  if (threads.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
        <span
          aria-hidden
          className="chip-lavender grid size-14 place-items-center rounded-2xl"
        >
          <MessagesSquare className="size-7" />
        </span>
        <div>
          <p className="font-semibold">{t("empty")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      </div>
    );
  }

  const day = (date: Date) =>
    format.dateTime(date, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: TIME_ZONE,
    });
  const today = day(new Date());

  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
      {threads.map((th) => {
        const names = th.participants.map((p) => p.name);
        return (
          <li key={th.id}>
            <Link
              href={`/messages/${th.id}`}
              className={cn(
                "flex items-start gap-3 px-4 py-4 outline-none transition-colors hover:bg-table-row-hover focus-visible:bg-brand-soft sm:gap-4 sm:px-6",
                th.unread && "bg-brand-soft/50"
              )}
            >
              <InitialsAvatar name={names[0] ?? "?"} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p
                    className={cn(
                      "truncate text-sm",
                      th.unread ? "font-bold" : "font-medium"
                    )}
                  >
                    {names.slice(0, 2).join(", ") || "—"}
                    {names.length > 2 && ` +${names.length - 2}`}
                  </p>
                  <time
                    dateTime={th.lastMessageAt.toISOString()}
                    className={cn(
                      "shrink-0 text-xs tabular-nums",
                      th.unread
                        ? "font-semibold text-brand-ink"
                        : "text-muted-foreground"
                    )}
                  >
                    {day(th.lastMessageAt) === today
                      ? format.dateTime(th.lastMessageAt, {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: TIME_ZONE,
                        })
                      : day(th.lastMessageAt)}
                  </time>
                </div>
                <p
                  className={cn(
                    "mt-0.5 truncate",
                    th.unread ? "font-bold" : "font-semibold"
                  )}
                >
                  {th.subject}
                </p>
                <div className="mt-0.5 flex items-center justify-between gap-3">
                  <p className="truncate text-sm text-muted-foreground">
                    {th.lastIsMine && `${t("you")} : `}
                    {th.preview}
                  </p>
                  {th.unread && (
                    <Badge className="bg-brand-ink text-card">
                      {t("unread")}
                    </Badge>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
