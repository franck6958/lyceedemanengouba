import { getFormatter, getTranslations } from "next-intl/server";
import { TIME_ZONE, type ThreadDetail } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";
import { InitialsAvatar } from "../initials-avatar";
import { ScrollToLatest } from "./scroll-to-latest";

export async function Conversation({ thread }: { thread: ThreadDetail }) {
  const [t, tRoles, format] = await Promise.all([
    getTranslations("messages"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  const { participants, messages } = thread;
  const isGroup = participants.length > 1;

  const day = (date: Date) =>
    format.dateTime(date, { dateStyle: "full", timeZone: TIME_ZONE });
  const today = day(new Date());

  return (
    <section className="rounded-2xl border bg-card shadow-sm">
      <header className="flex items-center gap-3 border-b px-4 py-4 sm:gap-4 sm:px-6">
        <InitialsAvatar name={participants[0]?.name ?? "?"} />
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight break-words">
            {thread.subject}
          </h1>
          <p className="mt-0.5 text-sm break-words text-muted-foreground">
            {isGroup
              ? participants.map((p) => p.name).join(", ")
              : participants
                  .map((p) => `${p.name} · ${tRoles(p.role)}`)
                  .join("")}
          </p>
        </div>
      </header>

      <ol className="flex flex-col px-4 py-5 sm:px-6">
        {messages.map((m, i) => {
          const previous = messages[i - 1];
          const newDay =
            !previous || day(previous.createdAt) !== day(m.createdAt);
          const follows = !newDay && previous.authorId === m.authorId;
          return (
            <li
              key={m.id}
              className={cn("flex flex-col", i > 0 && (follows ? "mt-1.5" : "mt-5"))}
            >
              {newDay && (
                <p className="mb-4 self-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground first-letter:uppercase">
                  {day(m.createdAt) === today ? t("today") : day(m.createdAt)}
                </p>
              )}
              <div
                className={cn(
                  "flex max-w-[85%] flex-col sm:max-w-[70%]",
                  m.isMine ? "items-end self-end" : "items-start self-start"
                )}
              >
                {/* Always read aloud; shown when it is not obvious. */}
                <p
                  className={cn(
                    "mb-1 px-1 text-xs font-semibold",
                    (follows || m.isMine || !isGroup) && "sr-only"
                  )}
                >
                  {m.isMine ? t("you") : m.authorName}
                </p>
                <div
                  className={cn(
                    "max-w-full rounded-2xl px-4 py-2.5",
                    m.isMine
                      ? "rounded-br-md bg-brand-soft"
                      : "rounded-bl-md bg-muted"
                  )}
                >
                  <p className="text-sm leading-relaxed break-words whitespace-pre-line sm:text-[0.95rem]">
                    {m.body}
                  </p>
                  <time
                    dateTime={m.createdAt.toISOString()}
                    className="mt-1 block text-right text-xs tabular-nums text-muted-foreground"
                  >
                    {format.dateTime(m.createdAt, {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: TIME_ZONE,
                    })}
                  </time>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <ScrollToLatest messageId={messages.at(-1)?.id} />
    </section>
  );
}
