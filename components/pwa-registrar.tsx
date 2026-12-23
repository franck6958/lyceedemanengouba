"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, X } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Banner = "hidden" | "ios" | "prompt";

export function PwaRegistrar() {
  const t = useTranslations("pwa");
  const [banner, setBanner] = useState<Banner>("hidden");
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    }

    if (sessionStorage.getItem("pwa-dismissed")) return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    if (standalone) return;

    if (/iphone|ipad|ipod/i.test(window.navigator.userAgent)) {
      // SSR-safe capability detection on mount; one extra render is fine here.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBanner("ios");
      return;
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setBanner("prompt");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    setBanner("hidden");
    sessionStorage.setItem("pwa-dismissed", "1");
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    dismiss();
  };

  if (banner === "hidden") return null;

  return (
    <div className="fixed inset-x-3 bottom-24 z-50 lg:bottom-4 mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-card p-3 shadow-lg sm:inset-x-auto sm:right-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t("installTitle")}</p>
        <p className="text-xs text-muted-foreground">
          {banner === "ios" ? t("installIos") : t("installText")}
        </p>
      </div>
      {banner === "prompt" && (
        <button
          type="button"
          onClick={install}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-grad-brand px-3.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-105 dark:text-[#140f22]"
        >
          <Download className="size-3.5" />
          {t("install")}
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("dismiss")}
        className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
