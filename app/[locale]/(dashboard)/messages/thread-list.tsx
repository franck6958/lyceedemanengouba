"use client";

import { useState } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { MessagesSquare, Paperclip, Search, SearchX, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { fold } from "@/lib/fold";
import {
  type DirectoryEntry,
  isOnline,
  type ThreadListItem,
  TIME_ZONE,
} from "@/lib/messaging-types";
import { cn } from "@/lib/utils";
import { ContactAvatar } from "./contact-avatar";
import { MessageTicks } from "./message-ticks";
import { NewThreadDialog } from "./new-thread-dialog";
import { PaneMessage } from "./pane-message";
import { useDayLabel } from "./use-day-label";

export function ThreadList({
  threads,
  directory,
}: {
  threads: ThreadListItem[];
  directory: DirectoryEntry[];
}) {
  const t = useTranslations("messages");
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const unread = threads.filter((thread) => thread.unread).length;

  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = threads.filter((th) => {
    if (unreadOnly && !th.unread) return false;
    const text = fold(
      `${th.participants.map((p) => p.name).join(" ")} ${th.subject} ${th.preview}`
    );
    return words.every((word) => text.includes(word));
  });

  return (
    <>
      <header className="flex flex-col gap-3 border-b p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight">{t("title")}</h1>
            <p className="text-xs text-muted-foreground">
              {t("unreadCount", { count: unread })}
            </p>
          </div>
          <NewThreadDialog directory={directory} />
        </div>
        {threads.length > 0 && (
          <>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 start-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={t("search")}
                placeholder={t("search")}
                className="h-11 w-full rounded-full border border-transparent bg-muted pe-11 ps-11 text-base outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 md:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("clearSearch")}
                  className="absolute top-1/2 end-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              {[false, true].map((only) => (
                <button
                  key={String(only)}
                  type="button"
                  aria-pressed={unreadOnly === only}
                  onClick={() => setUnreadOnly(only)}
                  className={cn(
                    "min-h-8 rounded-full px-3.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    unreadOnly === only
                      ? "bg-brand-ink text-card"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t(only ? "filterUnread" : "filterAll")}
                  {only && unread > 0 && ` · ${unread}`}
                </button>
              ))}
            </div>
          </>
        )}
      </header>

      <p role="status" className="sr-only">
        {words.length > 0 && t("found", { count: shown.length })}
      </p>
      {threads.length === 0 ? (
        <PaneMessage
          icon={MessagesSquare}
          title={t("empty")}
          text={t("emptyHint")}
        />
      ) : shown.length === 0 ? (
        <PaneMessage
          icon={SearchX}
          tone="chip-periwinkle"
          title={t(words.length > 0 ? "noThread" : "allRead")}
          text={t(words.length > 0 ? "noThreadHint" : "allReadHint")}
        />
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto p-2">
          {shown.map((thread) => (
            <ThreadRow key={thread.id} thread={thread} />
          ))}
        </ul>
      )}
    </>
  );
}

function ThreadRow({ thread: th }: { thread: ThreadListItem }) {
  const t = useTranslations("messages");
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const dayLabel = useDayLabel();
  const active = useSelectedLayoutSegment() === th.id;
  const names = th.participants.map((p) => p.name);
  const day = dayLabel(th.lastMessageAt, "short");

  return (
    <li>
      <Link
        href={`/messages/${th.id}`}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-2xl px-3 py-3 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
          active ? "bg-brand-soft" : "hover:bg-muted"
        )}
      >
        <ContactAvatar
          contacts={th.participants}
          online={th.participants.length === 1 && isOnline(th.participants[0], now)}
          className="size-12"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p
              className={cn(
                "truncate text-[0.95rem]",
                th.unread ? "font-bold" : "font-semibold"
              )}
            >
              {names.slice(0, 2).join(", ") || "—"}
              {names.length > 2 && ` +${names.length - 2}`}
            </p>
            <time
              dateTime={th.lastMessageAt.toISOString()}
              suppressHydrationWarning
              className={cn(
                "shrink-0 text-xs tabular-nums",
                th.unread
                  ? "font-bold text-brand-ink"
                  : "text-muted-foreground"
              )}
            >
              {day === t("today")
                ? format.dateTime(th.lastMessageAt, {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: TIME_ZONE,
                  })
                : day}
            </time>
          </div>
          <p
            dir="auto"
            className="truncate text-xs font-medium text-muted-foreground rtl:text-right"
          >
            {th.subject}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5">
            {th.lastStatus && (
              <MessageTicks
                status={th.lastStatus}
                className="text-muted-foreground"
                readClassName="text-brand-ink"
              />
            )}
            {th.previewIsFile && (
              <Paperclip
                aria-hidden
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            )}
            <p
              dir="auto"
              className={cn(
                "min-w-0 flex-1 truncate text-sm rtl:text-right",
                th.unread ? "font-semibold" : "text-muted-foreground"
              )}
            >
              {th.lastIsMine && <bdi className="sr-only">{t("you")} : </bdi>}
              {th.preview}
            </p>
            {th.unread && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand-ink px-1.5 text-xs font-bold tabular-nums text-card animate-in zoom-in-50">
                <span aria-hidden>
                  {th.unreadCount > 99 ? "99+" : th.unreadCount}
                </span>
                <span className="sr-only">
                  {t("unreadMessages", { count: th.unreadCount })}
                </span>
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}
