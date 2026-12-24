"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BellRing, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  enablePush,
  getPushState,
  type PushState,
} from "@/lib/notifications/push-client";
import { removePushSubscription } from "./push-actions";

type State = PushState | "loading";

export function PushToggle() {
  const t = useTranslations("push");
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getPushState().then((s) => active && setState(s));
    return () => {
      active = false;
    };
  }, []);

  const subscribe = async () => {
    setBusy(true);
    try {
      await enablePush();
      setState("on");
      toast.success(t("enabled"));
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const unsubscribe = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      toast.success(t("disabled"));
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  // Same height as the loaded row, so the page below does not jump.
  if (state === "loading") return <Skeleton className="h-14 rounded-xl" />;
  if (state === "notConfigured")
    return <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>;
  if (state === "unsupported")
    return <p className="text-sm text-muted-foreground">{t("unsupported")}</p>;

  const on = state === "on";
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3">
      <p className="flex items-center gap-2.5 text-sm font-medium">
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full",
            on ? "bg-success" : "bg-muted-foreground/50"
          )}
        />
        {t(on ? "statusOn" : "statusOff")}
      </p>
      <Button
        variant={on ? "outline" : "default"}
        size="sm"
        disabled={busy}
        onClick={on ? unsubscribe : subscribe}
      >
        {on ? <BellOff className="size-4" /> : <BellRing className="size-4" />}
        {t(on ? "disable" : "enable")}
      </Button>
    </div>
  );
}
