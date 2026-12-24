"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { useLocale } from "next-intl";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

type Api = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Api;
  }
}

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const PATIENCE = 20_000;
let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      // Lets the next screen try again.
      loading = null;
      script.remove();
      reject(new Error("Turnstile did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

export type TurnstileHandle = {
  /** The token to send along, waiting for it on a slow connection; null when
   *  the check could not be done. */
  take: () => Promise<string | null>;
};

/** Cloudflare's anti-robot check. Without a key it shows nothing and passes. */
export function Turnstile({
  siteKey,
  action,
  className,
  ref,
}: {
  siteKey: string | null;
  action: "login" | "signup" | "reset";
  className?: string;
  ref: Ref<TurnstileHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiting = useRef<((token: string) => void) | null>(null);
  const locale = useLocale();
  const { resolvedTheme } = useTheme();

  useImperativeHandle(ref, () => ({
    take: async () => {
      if (!siteKey) return "";
      const value =
        token.current ??
        (await new Promise<string | null>((resolve) => {
          const timer = setTimeout(() => resolve(null), PATIENCE);
          waiting.current = (arrived) => {
            clearTimeout(timer);
            resolve(arrived);
          };
        }));
      waiting.current = null;
      // A token works once: get the next one ready straight away.
      token.current = null;
      if (value && widget.current) window.turnstile?.reset(widget.current);
      return value;
    },
  }));

  useEffect(() => {
    if (!siteKey || !resolvedTheme) return;
    let gone = false;
    load().then(
      () => {
        if (gone || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          action,
          language: locale,
          theme: resolvedTheme === "dark" ? "dark" : "light",
          size: "flexible",
          callback: (value: string) => {
            token.current = value;
            waiting.current?.(value);
          },
          "expired-callback": () => (token.current = null),
          "error-callback": () => (token.current = null),
        });
      },
      () => {},
    );
    return () => {
      gone = true;
      token.current = null;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, action, locale, resolvedTheme]);

  if (!siteKey) return null;
  return <div ref={box} className={cn("min-h-[65px]", className)} />;
}
