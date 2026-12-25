"use client";

import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloudOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import {
  drop,
  flush,
  keepTyping,
  prepare,
  settle,
  useOnline,
  useWaiting,
  type Waiting,
} from "@/lib/lesson-book/device";
import { Differences } from "./session-content";
import { LockedChange } from "./session-form";
import { Panel } from "./ui";

/** The device is made ready at most this often. */
const EVERY = 10 * 60_000;
let lastPrepared = 0;

/** Sends what was written without network, and says what still waits. */
export function LessonSync({
  user,
  ready = true,
}: {
  user: string;
  /** False on the offline page: it already is the kept copy. */
  ready?: boolean;
}) {
  const t = useTranslations("lessonBook");
  const locale = useLocale();
  const router = useRouter();
  const online = useOnline();
  const waiting = useWaiting(user);
  const [isPending, startTransition] = useTransition();
  const count = waiting.filter((w) => w.state === "waiting").length;

  useEffect(() => {
    if (!online) return;
    let stopped = false;
    const run = async () => {
      const sent = await flush(user);
      if (stopped) return;
      if (sent > 0) {
        toast.success(t("sent", { count: sent }));
        if (ready) router.refresh();
      }
      if (ready && (sent > 0 || Date.now() - lastPrepared > EVERY)) {
        lastPrepared = Date.now();
        await prepare(user, locale).catch(() => {
          lastPrepared = 0;
        });
      }
    };
    void run();
    // "Online" only says there is a network, not that it goes anywhere.
    const timer = count > 0 ? setInterval(run, 60_000) : undefined;
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [online, user, count, ready, locale, router, t]);

  if (waiting.length === 0) return null;
  return (
    <div className="lesson-book mb-5 flex flex-col gap-3">
      {count > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-input bg-card px-4 py-3"
        >
          <CloudOff aria-hidden className="size-5 shrink-0" />
          <p className="min-w-0 flex-1">{t("waiting", { count })}</p>
          <Button
            variant="outline"
            disabled={isPending || !online}
            onClick={() =>
              startTransition(async () => {
                const sent = await flush(user);
                if (sent === 0) toast.error(t("errors.offline"));
                else if (ready) router.refresh();
              })
            }
          >
            {t("sendNow")}
          </Button>
        </div>
      )}
      {waiting
        .filter((w) => w.state !== "waiting")
        .map((w) => (
          <Stuck key={w.key} user={user} item={w} />
        ))}
    </div>
  );
}

/** One the server did not take: its author decides. */
function Stuck({ user, item }: { user: string; item: Waiting }) {
  const t = useTranslations("lessonBook");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const done = () => {
    keepTyping(user, item.key, null);
    drop(user, item.key);
    router.refresh();
  };

  if (item.state === "locked" && item.detail) {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{item.label}</p>
        <LockedChange
          user={user}
          sessionKey={item.key}
          id={item.detail}
          values={item.payload.values}
          onDone={() => router.refresh()}
        />
      </div>
    );
  }
  if (item.state === "conflict" && item.server) {
    const { payload, server } = item;
    const choose = (keep: "device" | "server") =>
      startTransition(async () => {
        const result = await settle(user, { payload, server }, keep);
        if ("ok" in result) {
          toast.success(t(keep === "device" ? "deviceKept" : "serverKept"));
          done();
        } else {
          toast.error(
            t.has(`errors.${result.error}`)
              ? t(`errors.${result.error}`)
              : t("error")
          );
        }
      });
    return (
      <Panel title={`${t("conflict.title")} · ${item.label}`}>
        <p className="mb-4">{t("conflict.text")}</p>
        {open ? (
          <Differences
            before={server.values}
            after={payload.values}
            labels={[t("conflict.server"), t("conflict.device")]}
          />
        ) : (
          <Button variant="outline" onClick={() => setOpen(true)}>
            {t("conflict.compare")}
          </Button>
        )}
        {open && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Button disabled={isPending} onClick={() => choose("device")}>
              {t("conflict.keepDevice")}
            </Button>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => choose("server")}
            >
              {t("conflict.keepServer")}
            </Button>
          </div>
        )}
      </Panel>
    );
  }
  return (
    <Panel title={`${t("refused")} · ${item.label}`}>
      <p className="mb-4">
        {item.detail && t.has(`errors.${item.detail}`)
          ? t(`errors.${item.detail}`)
          : t("error")}
      </p>
      {open ? (
        <div className="flex flex-col gap-3">
          <p className="rounded-lg border p-3 break-words whitespace-pre-line">
            {item.payload.values.lesson || "—"}
          </p>
          <Button variant="destructive" onClick={done}>
            {t("dropText")}
          </Button>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t("showText")}
        </Button>
      )}
    </Panel>
  );
}
