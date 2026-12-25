"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowDown, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type Contact,
  messageStatus,
  type ThreadDetail,
  TIME_ZONE,
} from "@/lib/messaging-types";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { ContactAvatar } from "../contact-avatar";
import { MessageTicks, type SendState } from "../message-ticks";
import { useDayLabel } from "../use-day-label";
import { MessageFiles, type ShownFile } from "./attachments";
import { Composer } from "./composer";
import { ConversationHeader } from "./conversation-header";
import { useLiveThread } from "./use-live-thread";
import { type OutboxMessage, useOutbox } from "./use-outbox";

/** Closer than this to the end, new messages scroll into view. */
const NEAR_END = 120;

type Shown = {
  id: string;
  body: string;
  createdAt: Date;
  authorId: string | null;
  authorName: string;
  isMine: boolean;
  files: ShownFile[];
  /** Only for one's own messages. */
  status: SendState | null;
  /** Still in this browser only. */
  pending: OutboxMessage | null;
};

export function Conversation({ thread }: { thread: ThreadDetail }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const dayLabel = useDayLabel();
  const participants = useLiveThread(thread);
  const { outbox, send, retry, discard } = useOutbox(thread.id);
  /** Those there from the start do not come in one by one. */
  const [initial] = useState(() => new Set(thread.messages.map((m) => m.id)));
  const [atEnd, setAtEnd] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  const arrived = new Set(thread.messages.map((m) => m.id));
  const messages: Shown[] = [
    ...thread.messages.map(({ attachments, ...m }) => ({
      ...m,
      files: attachments.map((a) => ({
        ...a,
        key: a.id,
        url: `/api/messages/attachments/${a.id}`,
      })),
      status: m.isMine ? messageStatus(m.createdAt, participants) : null,
      pending: null,
    })),
    ...outbox
      .filter((m) => !arrived.has(m.id))
      .map((m) => ({
        id: m.id,
        body: m.body,
        createdAt: m.createdAt,
        authorId: null,
        authorName: "",
        isMine: true,
        files: m.files,
        status: m.state,
        pending: m,
      })),
  ];
  const lastId = messages.at(-1)?.id;
  const lastMine = messages.findLast((m) => m.isMine)?.id;

  // Received or read since the page was made: the list must say so as well.
  const lastSent = thread.messages.findLast((m) => m.isMine);
  const outdated =
    !!lastSent &&
    messageStatus(lastSent.createdAt, participants) !==
      messageStatus(lastSent.createdAt, thread.participants);
  useEffect(() => {
    if (outdated) router.refresh();
  }, [outdated, router]);

  const toEnd = (behavior: ScrollBehavior) =>
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior,
    });

  useLayoutEffect(() => {
    if (follow.current) toEnd("instant");
  }, [lastId]);

  // The keyboard, a longer message or a new status line change the room left.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) toEnd("instant");
    });
    observer.observe(box);
    observer.observe(box.firstElementChild!);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      aria-label={thread.subject}
      className="flex min-h-0 flex-1 flex-col animate-in fade-in duration-200"
    >
      <ConversationHeader
        subject={thread.subject}
        participants={participants}
      />
      <div className="relative min-h-0 flex-1 bg-background">
        <div
          ref={scroller}
          onScroll={(e) => {
            const box = e.currentTarget;
            const near =
              box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END;
            follow.current = near;
            setAtEnd(near);
          }}
          className="h-full overflow-y-auto overscroll-contain"
        >
          <ol role="log" className="flex min-h-full flex-col justify-end px-3 py-4 sm:px-6">
            {messages.map((m, i) => {
              const previous = messages[i - 1];
              const next = messages[i + 1];
              const day = dayLabel(m.createdAt, "long");
              const newDay =
                !previous || dayLabel(previous.createdAt, "long") !== day;
              const sameAuthor = (other?: Shown) =>
                !!other &&
                other.isMine === m.isMine &&
                (m.isMine || other.authorId === m.authorId);
              const follows = !newDay && sameAuthor(previous);
              const last =
                !sameAuthor(next) ||
                dayLabel(next.createdAt, "long") !== day;
              return (
                <li
                  key={m.id}
                  className={cn(
                    "flex flex-col",
                    i > 0 && (follows ? "mt-1" : "mt-4"),
                    !initial.has(m.id) &&
                      "animate-in fade-in slide-in-from-bottom-3 duration-300"
                  )}
                >
                  {newDay && (
                    <p
                      suppressHydrationWarning
                      className="mb-4 self-center rounded-full border bg-card px-3.5 py-1 text-xs font-semibold text-muted-foreground shadow-xs first-letter:uppercase"
                    >
                      {day}
                    </p>
                  )}
                  <Bubble
                    message={m}
                    author={
                      participants.length > 1 && !m.isMine
                        ? (participants.find((p) => p.id === m.authorId) ?? null)
                        : null
                    }
                    isGroup={participants.length > 1}
                    first={!follows}
                    last={last}
                    statusLine={m.id === lastMine}
                    onRetry={retry}
                    onDiscard={discard}
                  />
                </li>
              );
            })}
          </ol>
        </div>
        {!atEnd && (
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => toEnd("smooth")}
            aria-label={t("toLatest")}
            className="absolute right-4 bottom-4 size-11 rounded-full bg-card shadow-lg animate-in fade-in zoom-in-75"
          >
            <ArrowDown className="size-5" />
          </Button>
        )}
      </div>
      <Composer
        onSend={(body, files) => {
          follow.current = true;
          send(body, files);
        }}
      />
    </section>
  );
}

function Bubble({
  message: m,
  author,
  isGroup,
  first,
  last,
  statusLine,
  onRetry,
  onDiscard,
}: {
  message: Shown;
  author: Contact | null;
  isGroup: boolean;
  /** First and last of a run by the same person. */
  first: boolean;
  last: boolean;
  statusLine: boolean;
  onRetry: (message: OutboxMessage) => void;
  onDiscard: (id: string) => void;
}) {
  const t = useTranslations("messages");
  const format = useFormatter();
  const failed = m.status === "failed";
  return (
    <div
      className={cn(
        "flex max-w-[86%] items-end gap-2 lg:max-w-[72%]",
        m.isMine ? "self-end" : "self-start"
      )}
    >
      {isGroup &&
        !m.isMine &&
        (last ? (
          <ContactAvatar
            contacts={author ? [author] : []}
            className="size-8 text-[0.65rem]"
          />
        ) : (
          <span className="w-8 shrink-0" />
        ))}
      <div
        className={cn(
          "flex min-w-0 flex-col",
          m.isMine ? "items-end" : "items-start"
        )}
      >
        {/* Always read aloud; shown when it is not obvious. */}
        <p
          className={cn(
            "mb-1 px-1 text-xs font-semibold text-muted-foreground",
            (!first || m.isMine || !isGroup) && "sr-only"
          )}
        >
          {m.isMine ? t("you") : m.authorName}
        </p>
        <div
          className={cn(
            "max-w-full rounded-[1.25rem] px-3.5 py-2 shadow-xs transition-opacity",
            m.isMine
              ? "bg-brand-ink text-card"
              : "border bg-card text-card-foreground",
            last && (m.isMine ? "rounded-br-md" : "rounded-bl-md"),
            m.files.length > 0 && "px-1.5 pt-1.5",
            m.status === "sending" && "opacity-75",
            failed && "ring-2 ring-destructive"
          )}
        >
          {m.files.length > 0 && <MessageFiles files={m.files} />}
          <div className={cn(m.files.length > 0 && "px-2 pt-1.5")}>
            {m.body && (
              <p className="text-[0.95rem] leading-relaxed break-words whitespace-pre-line">
                {m.body}
              </p>
            )}
            <p
              className={cn(
                "mt-0.5 flex items-center justify-end gap-1 text-[0.7rem] tabular-nums",
                m.isMine ? "opacity-90" : "text-muted-foreground"
              )}
            >
              <time dateTime={m.createdAt.toISOString()}>
                {format.dateTime(m.createdAt, {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: TIME_ZONE,
                })}
              </time>
              {m.status && (
                <MessageTicks
                  status={m.status}
                  readClassName="text-[#7ff0ff] dark:text-[#0b6b80]"
                />
              )}
            </p>
          </div>
        </div>
        {failed && m.pending ? (
          <div
            role="alert"
            className="mt-1.5 flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5"
          >
            <p className="px-1 text-xs font-medium text-destructive">
              {t(`errors.${m.pending.error ?? "send_failed"}`)}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onRetry(m.pending!)}
            >
              <RotateCw className="size-3.5" />
              {t("retry")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDiscard(m.id)}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              {t("discard")}
            </Button>
          </div>
        ) : (
          statusLine &&
          m.status && (
            <p
              // Said by the ticks already.
              aria-hidden
              className="mt-1 px-1 text-[0.7rem] font-medium text-muted-foreground"
            >
              {t(`status.${m.status}`)}
            </p>
          )
        )}
      </div>
    </div>
  );
}
