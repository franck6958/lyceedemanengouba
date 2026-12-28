"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  CircleCheck,
  CircleX,
  Clock,
  FileCheck,
  FileText,
  NotebookPen,
  Stamp,
  Undo2,
  LifeBuoy,
  type LucideIcon,
  Megaphone,
  Trophy,
  MessageCircle,
  UserCheck,
  UserPlus,
  UserX,
  Volume2,
  VolumeX,
  Wallet,
  Receipt,
  Mail,
  SlidersHorizontal,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { markNotificationsSeen } from "@/lib/notifications/actions";
import {
  isMuted,
  playChime,
  ringFor,
  setMuted,
  unlockChimeOnGesture,
} from "@/lib/notifications/chime";
import type { Feed, FeedItem } from "@/lib/notifications/feed-types";
import { enablePush, getPushState } from "@/lib/notifications/push-client";
import { cn } from "@/lib/utils";

export const NOTIFICATIONS_READ_EVENT = "notifications:read";

/** While the person is using the app. */
const POLL_MS = 10_000;
/** On screen, but untouched for a while. */
const IDLE_POLL_MS = 30_000;
const IDLE_AFTER_MS = 2 * 60_000;
/** Slower when the app is behind other windows, but it still rings. */
const HIDDEN_POLL_MS = 60_000;
/** An older entry that comes back into the list is not an arrival. */
const LATE_MS = 2 * 60_000;

/** Pages made of what the bell announces. */
const LIVE_PAGES = ["/dashboard", "/intendance", "/lesson-book", "/me/attendance", "/me/exams", "/messages", "/me/notifications", "/teacher-attendance"];

const LOOKS: Record<FeedItem["kind"], { icon: LucideIcon; tone: string }> = {
  message: { icon: MessageCircle, tone: "chip-aqua" },
  announcement_published: { icon: Megaphone, tone: "chip-periwinkle" },
  student_alert: { icon: LifeBuoy, tone: "bg-warning/10 text-warning" },
  absence_excuse: { icon: FileCheck, tone: "chip-aqua" },
  lesson_returned: { icon: Undo2, tone: "bg-warning/10 text-warning" },
  lesson_correction_accepted: { icon: NotebookPen, tone: "chip-mint" },
  lesson_correction_refused: { icon: NotebookPen, tone: "bg-warning/10 text-warning" },
  lesson_correction: { icon: NotebookPen, tone: "chip-aqua" },
  account_request: { icon: UserPlus, tone: "chip-lavender" },
  absence_recorded: {
    icon: CircleX,
    tone: "bg-destructive/10 text-destructive",
  },
  presence_recorded: { icon: CircleCheck, tone: "chip-mint" },
  results_published: { icon: FileText, tone: "chip-lavender" },
  exam_sent: { icon: FileCheck, tone: "chip-aqua" },
  honour_roll: { icon: Trophy, tone: "bg-gold/10 text-gold" },
  fee_payment_recorded: { icon: Wallet, tone: "chip-mint" },
  fee_due_reminder: { icon: Clock, tone: "bg-warning/10 text-warning" },
  family_notice: { icon: Mail, tone: "chip-periwinkle" },
  expense_accepted: { icon: Receipt, tone: "chip-mint" },
  expense_refused: { icon: Receipt, tone: "bg-warning/10 text-warning" },
  cancellation_accepted: { icon: Undo2, tone: "chip-mint" },
  cancellation_refused: { icon: Undo2, tone: "bg-warning/10 text-warning" },
  expense_threshold: { icon: SlidersHorizontal, tone: "chip-lavender" },
  teacher_absence_alert: {
    icon: UserX,
    tone: "bg-destructive/10 text-destructive",
  },
  teacher_absence_notice: {
    icon: UserX,
    tone: "bg-destructive/10 text-destructive",
  },
  teacher_absence_reminder: { icon: Clock, tone: "bg-warning/10 text-warning" },
  teacher_absence_update: { icon: UserCheck, tone: "chip-aqua" },
  teacher_excuse_received: { icon: FileCheck, tone: "chip-aqua" },
  seal_update: { icon: Stamp, tone: "chip-lavender" },
  teacher_excuse_answered: { icon: FileCheck, tone: "chip-mint" },
};

/** Everyone's bell: what is new for them, with a sound at each arrival. */
export function NotificationBell({ showAll }: { showAll: boolean }) {
  const t = useTranslations("notifications");
  const tRoles = useTranslations("roles");
  const tAlerts = useTranslations("studentAlerts");
  const tExpenses = useTranslations("intendance.expenses");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ feed: Feed; now: number } | null>(null);
  const [failed, setFailed] = useState(false);
  /** New when the panel opened: stays marked until it closes. */
  const [fresh, setFresh] = useState<string[]>([]);
  const [muted, setMutedState] = useState(false);
  const [rings, setRings] = useState(0);
  const known = useRef<{ keys: Set<string>; newest: number } | null>(null);

  const textOf = useCallback(
    (item: FeedItem) =>
      item.role
        ? t("wantsAccount", { role: tRoles(item.role) })
        : item.alert
          ? tAlerts(`reasons.${item.alert.kind}`, {
              before: item.alert.before ?? 0,
              after: item.alert.after ?? 0,
              days: item.alert.days ?? 0,
            })
          : item.threshold === undefined
            ? item.text
            : item.threshold === null
              ? tExpenses("noThreshold")
              : tExpenses("threshold", { amount: item.title }),
    [t, tRoles, tAlerts, tExpenses]
  );

  // Called from timers and events, which must see the current page.
  const announce = useRef<(items: FeedItem[], sound: boolean) => void>(() => {});
  useEffect(() => {
    announce.current = (arrivals, sound) => {
      if (sound) ringFor(arrivals[0].key);
      setRings((n) => n + 1);
      // The page on screen shows what just arrived by itself; a request also
      // updates the menu.
      if (
        LIVE_PAGES.some((page) => pathname.startsWith(page)) ||
        arrivals.some(
          (item) =>
            item.kind === "account_request" ||
            item.href.split("?")[0] === pathname
        )
      ) {
        router.refresh();
      }
      const [first] = arrivals;
      if (first.href === pathname) return;
      toast(first.title, {
        id: first.key,
        description: (
          <span className="line-clamp-6 whitespace-pre-line">
            {textOf(first)}
          </span>
        ),
        action: { label: t("open"), onClick: () => router.push(first.href) },
      });
    };
  });

  const refresh = useCallback(async (sound = true) => {
    try {
      const response = await fetch("/api/notifications/unread");
      if (!response.ok) throw new Error(String(response.status));
      const feed: Feed = await response.json();
      const before = known.current;
      const arrivals = before
        ? feed.items.filter(
            (item) =>
              item.unread &&
              !before.keys.has(item.key) &&
              Date.parse(item.at) > before.newest - LATE_MS
          )
        : [];
      known.current = {
        keys: new Set([
          ...(before?.keys ?? []),
          ...feed.items.map((item) => item.key),
        ]),
        newest: Math.max(
          before?.newest ?? 0,
          ...feed.items.map((item) => Date.parse(item.at))
        ),
      };
      setData({ feed, now: Date.now() });
      setFailed(false);
      if (arrivals.length > 0) announce.current(arrivals, sound);
      return feed;
    } catch {
      // Offline: try again at the next tick.
      setFailed(true);
      return null;
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    let usedAt = Date.now();
    const pollDelay = () => {
      if (document.visibilityState !== "visible") return HIDDEN_POLL_MS;
      return Date.now() - usedAt < IDLE_AFTER_MS ? POLL_MS : IDLE_POLL_MS;
    };
    const schedule = () => {
      clearTimeout(timer);
      if (!active) return;
      timer = setTimeout(tick, pollDelay());
    };
    const tick = () => void refresh().finally(schedule);
    const onVisibility = () =>
      document.visibilityState === "visible" ? tick() : schedule();
    const onUse = () => {
      const wasIdle = Date.now() - usedAt >= IDLE_AFTER_MS;
      usedAt = Date.now();
      if (wasIdle) tick();
    };
    const onRead = () => void refresh();
    // A push alert wakes the open tabs at once. In a hidden one, the device
    // already plays its own sound.
    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "notification") {
        void refresh(document.visibilityState === "visible");
      }
    };
    tick();
    const relock = unlockChimeOnGesture();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(NOTIFICATIONS_READ_EVENT, onRead);
    window.addEventListener("online", tick);
    window.addEventListener("pointerdown", onUse);
    window.addEventListener("keydown", onUse);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      active = false;
      clearTimeout(timer);
      relock();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, onRead);
      window.removeEventListener("online", tick);
      window.removeEventListener("pointerdown", onUse);
      window.removeEventListener("keydown", onUse);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [refresh]);

  const changeOpen = async (next: boolean) => {
    setOpen(next);
    if (!next) return setFresh([]);
    setMutedState(isMuted());
    const feed = (await refresh(false)) ?? data?.feed;
    if (!feed) return;
    const unread = feed.items.filter((item) => item.unread);
    setFresh(unread.map((item) => item.key));
    // Messages stay unread until their conversation is opened.
    if (feed.unread > unread.filter((i) => i.kind === "message").length) {
      await markNotificationsSeen(feed.items[0].at).catch(() => {});
      await refresh(false);
    }
  };

  const toggleSound = () => {
    setMuted(!muted);
    setMutedState(!muted);
    if (muted) playChime();
  };

  const count = data?.feed.unread ?? 0;
  const label = count > 0 ? t("unread", { count }) : t("title");
  const soundLabel = t(muted ? "soundOff" : "soundOn");
  const items = data?.feed.items ?? [];

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          className="border bg-card text-brand-ink hover:bg-brand-soft hover:text-brand-ink data-[state=open]:bg-brand-soft"
        >
          <Bell
            key={`bell-${rings}`}
            className={cn("size-[1.15rem]", rings > 0 && "bell-ring")}
          />
          {count > 0 && (
            <span
              key={`count-${count}`}
              aria-hidden
              className="absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#d6264a] px-1 text-[0.65rem] font-bold text-white ring-2 ring-background animate-in zoom-in-50"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label={t("title")}
        className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="font-bold tracking-tight">{t("title")}</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label={soundLabel}
            title={soundLabel}
            onClick={toggleSound}
            className={muted ? "text-muted-foreground" : "text-brand-ink"}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
        </div>

        <PushPrompt />

        {items.length === 0 ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-muted-foreground"
          >
            <span
              aria-hidden
              className="grid size-12 place-items-center rounded-2xl chip-lavender"
            >
              <Bell className="size-6" />
            </span>
            {data ? t("empty") : failed ? t("offline") : t("loading")}
          </div>
        ) : (
          <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain p-1.5">
            {items.map((item) => {
              const { icon: Icon, tone } = LOOKS[item.kind];
              const isNew = item.unread || fresh.includes(item.key);
              const text = textOf(item);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={() => changeOpen(false)}
                    className={cn(
                      "flex gap-3 rounded-xl px-2.5 py-2.5 outline-none transition-colors hover:bg-accent focus-visible:bg-accent",
                      isNew && "bg-brand-soft/60"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl",
                        tone
                      )}
                    >
                      <Icon className="size-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate">{t(`kinds.${item.kind}`)}</span>
                        <time dateTime={item.at} className="shrink-0">
                          {format.relativeTime(
                            new Date(item.at),
                            Math.max(data!.now, Date.parse(item.at))
                          )}
                        </time>
                      </span>
                      <span
                        className={cn(
                          "line-clamp-2 text-sm wrap-anywhere",
                          isNew ? "font-bold" : "font-medium"
                        )}
                      >
                        {item.title}
                      </span>
                      {text && (
                        <span className="line-clamp-6 whitespace-pre-line text-xs text-muted-foreground wrap-anywhere">
                          {text}
                        </span>
                      )}
                    </span>
                    {isNew && (
                      <span className="mt-1 size-2 shrink-0 self-center rounded-full bg-primary">
                        <span className="sr-only">{t("new")}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {showAll && (
          <div className="border-t p-2">
            <Button asChild variant="ghost" size="sm" className="w-full text-brand-ink">
              <Link href="/me/notifications" onClick={() => changeOpen(false)}>
                {t("showAll")}
              </Link>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Offers alerts on this device, instant and even with the app closed. Hidden
 *  once they are on, or refused in the browser. */
function PushPrompt() {
  const t = useTranslations("push");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getPushState().then((state) => {
      if (active) setShown(state === "off" && Notification.permission !== "denied");
    });
    return () => {
      active = false;
    };
  }, []);

  if (!shown) return null;

  const enable = async () => {
    setBusy(true);
    try {
      await enablePush();
      toast.success(t("enabled"));
      setShown(false);
    } catch {
      toast.error(t("error"));
      setShown(Notification.permission !== "denied");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3 border-b bg-brand-soft/60 px-4 py-3">
      <BellRing aria-hidden className="size-5 shrink-0 text-brand-ink" />
      <p className="min-w-0 flex-1 text-xs">{t("prompt")}</p>
      <Button size="sm" disabled={busy} onClick={enable}>
        {t("enable")}
      </Button>
    </div>
  );
}
