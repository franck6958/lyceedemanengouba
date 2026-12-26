"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

/** Set by Next.js when a page opened before the last release calls the server. */
const OUTDATED_HEADER = "x-nextjs-action-not-found";
const RELOADED_AT = "outdated-reload";
/** A page still refused this soon after a reload is not reloaded again. */
const PAUSE = 60_000;
const TOAST = "outdated-page";

const isSignIn = () => /\/login(\/forgot)?\/?$/.test(window.location.pathname);

/** Signing in is quick to retype; the long sign-up form shares its address. */
const isShortForm = () =>
  [...document.querySelectorAll<HTMLInputElement>("form input")].filter(
    (input) => input.value && !["hidden", "checkbox"].includes(input.type),
  ).length <= 2;

/**
 * Reloads a page left open while a new version of the site went live: its
 * buttons no longer work. Once someone has started working on the page, it
 * asks instead, so that nothing typed is lost.
 */
export function OutdatedPage() {
  const t = useTranslations("outdated");

  useEffect(() => {
    let touchedOn: string | null = null;
    const touch = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("main, form, [role=dialog]")) {
        touchedOn = window.location.pathname;
      }
    };

    const original = window.fetch;
    const reload = () => {
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      window.location.reload();
    };
    const onOutdated = () => {
      const last = Number(sessionStorage.getItem(RELOADED_AT));
      const untouched = touchedOn !== window.location.pathname;
      if (Date.now() - last > PAUSE && (untouched || (isSignIn() && isShortForm())))
        return reload();
      toast.warning(t("title"), {
        id: TOAST,
        description: t("text"),
        duration: Infinity,
        action: { label: t("reload"), onClick: reload },
      });
    };
    const watched: typeof fetch = async (...args) => {
      const response = await original(...args);
      if (response.headers.get(OUTDATED_HEADER) !== "1") return response;
      onOutdated();
      // Left unanswered: the error would take the whole page down, and with it
      // what was typed.
      return new Promise<Response>(() => {});
    };
    window.fetch = watched;

    document.addEventListener("input", touch, true);
    document.addEventListener("click", touch, true);
    return () => {
      if (window.fetch === watched) window.fetch = original;
      document.removeEventListener("input", touch, true);
      document.removeEventListener("click", touch, true);
    };
  }, [t]);

  // After a reload on the sign-in pages, says why the form is empty again.
  useEffect(() => {
    const last = Number(sessionStorage.getItem(RELOADED_AT));
    if (last && Date.now() - last < 15_000 && isSignIn()) {
      const timer = setTimeout(() => toast.info(t("done"), { id: TOAST }), 300);
      return () => clearTimeout(timer);
    }
  }, [t]);

  return null;
}
