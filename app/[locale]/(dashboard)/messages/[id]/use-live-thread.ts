import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import type { Contact, Presence, ThreadDetail } from "@/lib/messaging-types";

const POLL_MS = 5_000;

const parse = (time: string | null) => (time ? new Date(time) : null);
const latest = (a: Date | null, b: Date | null) =>
  !a || (b && b > a) ? b : a;

/** Keeps an open conversation up to date: who read what, and new messages. */
export function useLiveThread(thread: ThreadDetail): Contact[] {
  const router = useRouter();
  const [live, setLive] = useState<Presence[]>([]);
  const lastId = useRef<string | null>(null);
  useEffect(() => {
    lastId.current = thread.messages.at(-1)?.id ?? null;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const tick = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/messages/${thread.id}/status`);
        if (!active) return;
        if (response.ok) {
          const status = await response.json();
          if (!active) return;
          setLive(
            status.participants.map(
              (p: { id: string; lastReadAt: string | null; lastSeenAt: string | null }) => ({
                id: p.id,
                lastReadAt: parse(p.lastReadAt),
                lastSeenAt: parse(p.lastSeenAt),
              })
            )
          );
          if (status.lastMessageId !== lastId.current) router.refresh();
        }
      } catch {
        // Offline: try again at the next tick.
      }
      if (active) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [thread.id, router]);

  return thread.participants.map((p) => {
    const now = live.find((l) => l.id === p.id);
    return now
      ? {
          ...p,
          lastReadAt: latest(p.lastReadAt, now.lastReadAt),
          lastSeenAt: latest(p.lastSeenAt, now.lastSeenAt),
        }
      : p;
  });
}
