"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";

const onFullscreen = (change: () => void) => {
  document.addEventListener("fullscreenchange", change);
  return () => document.removeEventListener("fullscreenchange", change);
};

/** "none" where the browser has no full screen, such as on an iPhone. */
function useFullscreen() {
  return useSyncExternalStore(
    onFullscreen,
    () =>
      document.fullscreenEnabled
        ? document.fullscreenElement
          ? "on"
          : "off"
        : "none",
    () => "none"
  );
}

export function FullscreenButton() {
  const t = useTranslations("council");
  const fullscreen = useFullscreen();
  if (fullscreen === "none") return null;

  const label = t(fullscreen === "on" ? "exitFullscreen" : "fullscreen");
  const Icon = fullscreen === "on" ? Minimize : Maximize;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() =>
        void (fullscreen === "on"
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen()
        ).catch(() => {})
      }
    >
      <Icon className="size-5" />
    </Button>
  );
}
