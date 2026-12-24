"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";

export const NOTIFICATIONS_READ_EVENT = "notifications:read";

const POLL_MS = 30_000;

type Unread = {
  count: number;
  latest: { id: string; subject: string } | null;
};

/** Unread messages of a parent, or account requests waiting for the direction.
 *  Refreshed while the app is on screen. */
export function NotificationBell({
  initial,
  requests = false,
}: {
  initial: Unread;
  requests?: boolean;
}) {
  const t = useTranslations("notifications");
  const [count, setCount] = useState(initial.count);
  const latestId = useRef(initial.latest?.id ?? null);
  const shown = useRef(initial.count);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/notifications/unread");
        if (!response.ok || !active) return;
        const next: Unread = await response.json();
        if (!active) return;
        // An answered request leaves an older one on top: that one isn't new.
        const isNew = !requests || next.count > shown.current;
        setCount(next.count);
        // Brings the menu and the list of requests up to date as well.
        if (requests && next.count !== shown.current) router.refresh();
        shown.current = next.count;
        if (next.latest && next.latest.id !== latestId.current) {
          latestId.current = next.latest.id;
          if (isNew) {
            toast.info(
              requests
                ? t("newRequest", { name: next.latest.subject })
                : next.latest.subject
            );
          }
        }
      } catch {
        // Offline: try again at the next tick.
      }
    };
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(NOTIFICATIONS_READ_EVENT, refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, refresh);
    };
  }, [requests, router, t]);

  const label =
    count > 0 ? t(requests ? "requests" : "unread", { count }) : t("title");
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="border bg-card text-brand-ink hover:bg-brand-soft"
    >
      <Link
        href={requests ? "/settings/users" : "/me/notifications"}
        aria-label={label} title={label}>
        <Bell className="size-[1.15rem]" />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#d6264a] px-1 text-[0.65rem] font-bold text-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
