"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  Bell,
  Download,
  Share,
  SquarePlus,
  X,
  Zap,
} from "lucide-react";
import { AppIconSvg } from "@/components/app-icon-svg";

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
    // Also fires when the app is installed from the browser's own menu.
    const onInstalled = () => setBanner("hidden");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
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

  const perks = [
    { icon: Zap, label: t("perkFast") },
    { icon: Bell, label: t("perkAlerts") },
    { icon: BadgeCheck, label: t("perkFree") },
  ];
  const iosSteps = [
    { icon: Share, label: t("iosShare") },
    { icon: SquarePlus, label: t("iosAdd") },
  ];

  return (
    <section
      aria-labelledby="pwa-title"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-sm overflow-hidden rounded-3xl border bg-card shadow-2xl animate-in fade-in slide-in-from-bottom-6 duration-500 motion-reduce:animate-none sm:inset-x-auto sm:right-4 sm:w-96 lg:bottom-4"
    >
      <div aria-hidden="true" className="h-1.5 bg-grad-brand" />
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("dismiss")}
        className="absolute top-3.5 right-2 inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>

      <div className="p-4">
        <div className="flex items-center gap-3.5 pr-8">
          <span className="shrink-0 rounded-[15px] shadow-lg">
            <AppIconSvg size={64} shape="tile" />
          </span>
          <div className="min-w-0">
            <h2 id="pwa-title" className="text-base font-bold tracking-tight">
              {t("installTitle")}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t("installText")}
            </p>
          </div>
        </div>

        {banner === "ios" ? (
          <ol className="mt-4 space-y-2">
            {iosSteps.map(({ icon: Icon, label }, index) => (
              <li
                key={label}
                className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5 text-sm font-medium"
              >
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">
                  {index + 1}
                </span>
                <span className="flex-1">{label}</span>
                <Icon
                  aria-hidden="true"
                  className="size-5 shrink-0 text-secondary-foreground"
                />
              </li>
            ))}
          </ol>
        ) : (
          <>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {perks.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  {label}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={dismiss}
                className="h-11 rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {t("later")}
              </button>
              <button
                type="button"
                onClick={install}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#6d3fd1] text-sm font-semibold text-white transition hover:brightness-110"
              >
                <Download aria-hidden="true" className="size-4" />
                {t("install")}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
