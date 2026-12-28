"use client";

import { type ReactNode, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  LoaderCircle,
  Minimize,
  MonitorUp,
  RefreshCw,
  StickyNote,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { pageWithin } from "@/lib/briefcase/rules";
import { cn } from "@/lib/utils";
import { KindIcon } from "./ui";

/** 0: the whole page. Otherwise, its width compared with the screen's. */
const ZOOMS = [0, 1, 1.5, 2, 2.75];
const SAVE_AFTER = 800;
const SWIPE = 50;

const onFullscreen = (change: () => void) => {
  document.addEventListener("fullscreenchange", change);
  return () => document.removeEventListener("fullscreenchange", change);
};
const useProjected = () =>
  useSyncExternalStore(
    onFullscreen,
    () => !!document.fullscreenElement,
    () => false
  );

export type ReaderProps = {
  title: string;
  /** Class and subject, or teacher. */
  detail: string;
  pages: { src: string; width: number; height: number }[];
  /** A Word or PowerPoint file, opened by the phone's own app. */
  file: { href: string; name: string } | null;
  note?: string | null;
  start: number;
  /** Called with the page reached, once it has been looked at. */
  onReach?: (page: number) => void;
  back: string;
  /** A full load: the page kept on the device has no other way out. */
  hardBack?: () => void;
  /** Under the page, except on the projector. */
  actions?: ReactNode;
  /** Instead of the page when there is no course. */
  empty?: ReactNode;
};

/** Reads a course page by page, and shows it to the class in full screen. */
export function CourseReader({
  title,
  detail,
  pages,
  file,
  note,
  start,
  onReach,
  back,
  hardBack,
  actions,
  empty,
}: ReaderProps) {
  const t = useTranslations("briefcase");
  const [page, setPage] = useState(() => pageWithin(start, pages.length));
  const [zoom, setZoom] = useState(0);
  const [state, setState] = useState<"loading" | "shown" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const projected = useProjected();
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const reach = useEffectEvent((n: number) => onReach?.(n));
  const total = pages.length;
  const current = pages[page - 1];

  const go = (to: number) => {
    const next = pageWithin(to, total);
    if (next === page) return;
    setPage(next);
    setState("loading");
    setAttempt(0);
    sheet.current?.scrollTo(0, 0);
  };
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    // Space presses the button that has the focus.
    if (e.key === " " && target.closest("button, a")) return;
    const rtl = document.documentElement.dir === "rtl";
    const by = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      PageDown: 1,
      PageUp: -1,
      " ": 1,
    }[e.key];
    if (by) {
      e.preventDefault();
      go(page + by);
    } else if (e.key === "Home") go(1);
    else if (e.key === "End") go(total);
  });
  useEffect(() => {
    if (total === 0) return;
    const listener = (e: KeyboardEvent) => key(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [total]);

  // Turning quickly through the pages only counts the one stopped at.
  const saved = useRef(page);
  useEffect(() => {
    if (saved.current === page) return;
    const save = () => {
      if (saved.current === page) return;
      saved.current = page;
      reach(page);
    };
    const timer = setTimeout(save, SAVE_AFTER);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [page]);
  const leaving = useRef(() => {});
  useEffect(() => {
    leaving.current = () => {
      if (saved.current === page) return;
      saved.current = page;
      onReach?.(page);
    };
  });

  // The screen stays on while the class copies.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const stay = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      const got = await navigator.wakeLock?.request("screen").catch(() => null);
      if (stopped) void got?.release();
      else lock = got ?? null;
    };
    void stay();
    document.addEventListener("visibilitychange", stay);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", stay);
      void lock?.release().catch(() => {});
    };
  }, []);

  const project = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    // Some phones have no full screen: the page then stays as it is.
    await root.current?.requestFullscreen?.().catch(() => {});
    // A sheet is taller than a wide screen: its width is what can be read.
    if (document.fullscreenElement && window.innerWidth > window.innerHeight) setZoom(1);
  };
  const canProject =
    useSyncExternalStore(
      () => () => {},
      () => document.fullscreenEnabled,
      () => false
    ) && total > 0;

  const close = (
    <X className="size-5" aria-hidden />
  );
  const arrow =
    "size-12 rounded-full border-primary/50 [&_svg:not([class*='size-'])]:size-6";

  return (
    <div
      ref={root}
      className="flex h-dvh flex-col bg-background text-sm"
    >
      {!projected && (
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-2 sm:px-4">
          {hardBack ? (
            <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={t("close")} onClick={() => { leaving.current(); hardBack(); }}>
              {close}
            </Button>
          ) : (
            <Button asChild variant="ghost" size="icon" className="size-11">
              <Link href={back} aria-label={t("close")} onClick={() => leaving.current()}>
                {close}
              </Link>
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-bold sm:text-base">{title}</h1>
            <p className="truncate text-xs text-muted-foreground">{detail}</p>
          </div>
          {total > 0 && (
            <>
              <Button type="button" variant="ghost" size="icon" className="size-11" disabled={zoom === 0} aria-label={t("smaller")} title={t("smaller")} onClick={() => setZoom((z) => Math.max(0, z - 1))}>
                <ZoomOut className="size-5" />
              </Button>
              <Button type="button" variant="ghost" size="icon" className="size-11" disabled={zoom === ZOOMS.length - 1} aria-label={t("bigger")} title={t("bigger")} onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}>
                <ZoomIn className="size-5" />
              </Button>
            </>
          )}
          {canProject && (
            <Button type="button" variant="ghost" size="icon" className="size-11 text-brand-ink" aria-label={t("project")} title={t("project")} onClick={() => void project()}>
              <MonitorUp className="size-5" />
            </Button>
          )}
        </header>
      )}

      {/* Never on the projector: it is the teacher's own. */}
      {note && !projected && (
        <details className="shrink-0 border-b bg-warning/10 px-4 py-2.5">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold">
            <StickyNote aria-hidden className="size-4 shrink-0" />
            {t("myNote")}
          </summary>
          <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-line wrap-anywhere">{note}</p>
        </details>
      )}

      {total === 0 && empty ? (
        <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          {empty}
        </main>
      ) : total === 0 ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <KindIcon kind="office" className="size-16" />
          <div className="max-w-sm">
            <p className="font-bold wrap-anywhere">{file?.name}</p>
            <p className="mt-1 text-muted-foreground">{t("officeOpen")}</p>
          </div>
          {file && (
            <Button asChild size="lg">
              <a href={file.href} download={file.name}>
                {file.href.startsWith("blob:") ? <ExternalLink aria-hidden /> : <Download aria-hidden />}
                {t("openFile")}
              </a>
            </Button>
          )}
        </main>
      ) : (
        <>
          <main
            ref={sheet}
            tabIndex={0}
            aria-label={title}
            onTouchStart={(e) => {
              touch.current =
                e.touches.length === 1
                  ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
                  : null;
            }}
            onTouchEnd={(e) => {
              const from = touch.current;
              touch.current = null;
              // Zoomed in, a finger moves the page around.
              if (!from || ZOOMS[zoom] > 1) return;
              const dx = e.changedTouches[0].clientX - from.x;
              const dy = e.changedTouches[0].clientY - from.y;
              if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
              const rtl = document.documentElement.dir === "rtl";
              go(page + (dx < 0 !== rtl ? 1 : -1));
            }}
            className={cn(
              "relative min-h-0 flex-1 overflow-auto outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50",
              projected ? "bg-white" : "p-3 sm:p-5",
              zoom === 0 && "flex items-center justify-center overflow-hidden"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- private, or kept on the device */}
            <img
              key={`${page}-${attempt}`}
              ref={(image) => {
                // Already there before React listens.
                if (image?.complete && image.naturalWidth > 0) setState("shown");
              }}
              src={attempt ? `${current.src}?again=${attempt}` : current.src}
              alt={t("pageOf", { page, total })}
              width={current.width}
              height={current.height}
              draggable={false}
              onLoad={() => setState("shown")}
              onError={() => setState("failed")}
              style={zoom === 0 ? undefined : { width: `${ZOOMS[zoom] * 100}%` }}
              className={cn(
                "bg-white",
                !projected && "rounded-xl shadow-md",
                zoom === 0
                  ? "h-auto max-h-full w-auto max-w-full object-contain"
                  : "mx-auto h-auto max-w-none",
                state === "failed" && "invisible"
              )}
            />
            {state === "loading" && (
              <LoaderCircle aria-hidden className="absolute top-1/2 left-1/2 size-8 -translate-1/2 animate-spin text-brand-ink" />
            )}
            {state === "failed" && (
              <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
                <p>{t("pageFailed")}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setState("loading");
                    setAttempt((n) => n + 1);
                  }}
                >
                  <RefreshCw aria-hidden />
                  {t("retry")}
                </Button>
              </div>
            )}
          </main>
          <footer
            className={cn(
              "flex shrink-0 items-center justify-between gap-3 border-t bg-card px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]",
              projected && "py-1.5",
              actions && !projected && "pb-2.5"
            )}
          >
            <Button type="button" variant="outline" size="icon" className={arrow} disabled={page === 1} aria-label={t("previous")} onClick={() => go(page - 1)}>
              <ChevronLeft />
            </Button>
            <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-5 gap-y-1">
              {projected && <span className="truncate text-muted-foreground">{detail}</span>}
              <p role="status" className="font-bold tabular-nums">
                {t("pageOf", { page, total })}
              </p>
              {projected && (
                <button
                  type="button"
                  onClick={() => void project()}
                  className="inline-flex min-h-9 items-center gap-2 rounded font-semibold text-brand-ink underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <Minimize aria-hidden className="size-4" />
                  {t("leaveProjection")}
                </button>
              )}
            </div>
            <Button type="button" variant="outline" size="icon" className={arrow} disabled={page === total} aria-label={t("nextPage")} onClick={() => go(page + 1)}>
              <ChevronRight />
            </Button>
          </footer>
          {/* The next page is there before it is asked for. */}
          {pages[page] && <link rel="prefetch" as="image" href={pages[page].src} />}
        </>
      )}
      {actions && !projected && (
        // The page on screen counts, even left at once.
        <div
          onClickCapture={() => leaving.current()}
          className="shrink-0 border-t bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        >
          <div className="mx-auto w-full max-w-3xl">{actions}</div>
        </div>
      )}
    </div>
  );
}
