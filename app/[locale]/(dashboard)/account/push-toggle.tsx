"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BellRing, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { savePushSubscription, removePushSubscription } from "./push-actions";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "loading" | "unsupported" | "notConfigured" | "off" | "on";

export function PushToggle() {
  const t = useTranslations("push");
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const apply = (s: State) => {
      if (active) setState(s);
    };
    (async () => {
      if (!VAPID) return apply("notConfigured");
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        return apply("unsupported");
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        apply(sub ? "on" : "off");
      } catch {
        apply("off");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const subscribe = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID!),
      });
      const json = sub.toJSON();
      const res = await savePushSubscription({
        endpoint: json.endpoint!,
        keys: { p256dh: json.keys!.p256dh, auth: json.keys!.auth },
      });
      if (res?.error) throw new Error(res.error);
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

  if (state === "loading") return null;
  if (state === "notConfigured")
    return <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>;
  if (state === "unsupported")
    return <p className="text-sm text-muted-foreground">{t("unsupported")}</p>;

  return state === "on" ? (
    <Button variant="outline" size="sm" disabled={busy} onClick={unsubscribe}>
      <BellOff className="size-4" />
      {t("disable")}
    </Button>
  ) : (
    <Button size="sm" disabled={busy} onClick={subscribe}>
      <BellRing className="size-4" />
      {t("enable")}
    </Button>
  );
}
