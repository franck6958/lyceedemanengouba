"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CircleCheck,
  CircleX,
  Clock,
  CloudOff,
  DoorOpen,
  LoaderCircle,
  MapPin,
  MapPinOff,
  QrCode,
  X,
} from "lucide-react";
import { GateCamera } from "@/app/[locale]/(screen)/discipline/gate/gate-camera";
import { playTone } from "@/app/[locale]/(screen)/discipline/gate/gate-sound";
import { Notice } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { currentLesson, savePresence } from "@/lib/briefcase/class-device";
import { classHref } from "@/lib/briefcase/class-rules";
import { opensOffline, prepareBriefcase } from "@/lib/briefcase/device";
import { useMounted, useOnline } from "@/lib/lesson-book/device";
import {
  flushScans,
  keepScan,
  newScan,
  prepareCheckIn,
  sendScan,
  useWaitingScans,
  type Sent,
} from "@/lib/teacher-attendance/device";
import { metresText } from "@/lib/teacher-attendance/rules";
import type { CheckInLesson, Scan } from "@/lib/teacher-attendance/types";
import { cn } from "@/lib/utils";
import { localName } from "@/lib/names";

/** How long a scan waits for a first position. */
const POSITION_MS = 12_000;
/** Precise enough: no need to wait for better. */
const GOOD_METRES = 50;
/** An older position may come from the house. */
const FRESH_MS = 60_000;
const RETRY_MS = 20_000;
/** Long enough to read the answer before the class mode opens. */
const ENTER_MS = 1_200;

type Position = NonNullable<Scan["position"]>;
type Shown = Sent | { status: "kept"; at: string };

/** The code in the address a QR code opens, whatever the site's domain. */
const codeIn = (text: string) =>
  text.match(/\/s\/([\w-]{15,80})\/?$/)?.[1] ?? null;

/** Follows the position while the page is open. */
function usePosition() {
  const latest = useRef<{ position: Position; at: number } | null>(null);
  const [state, setState] = useState<"wait" | "on" | "off">("wait");
  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = setTimeout(() => setState("off"));
      return () => clearTimeout(timer);
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        latest.current = {
          position: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          },
          at: timestamp,
        };
        setState("on");
      },
      (error) => {
        // A phone that finds nothing yet keeps looking.
        if (error.code === error.PERMISSION_DENIED) setState("off");
      },
      { enableHighAccuracy: true, maximumAge: 10_000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const get = async (): Promise<Position | null> => {
    const fresh = () =>
      latest.current && Date.now() - latest.current.at < FRESH_MS
        ? latest.current.position
        : null;
    if (state === "off") return null;
    const until = Date.now() + POSITION_MS;
    // Waits for a position, then a little for a good one.
    while (Date.now() < until) {
      const found = fresh();
      if (found && (found.accuracy <= GOOD_METRES || Date.now() > until - 6_000)) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return fresh();
  };
  return [state, get] as const;
}

/**
 * Where a teacher scans the code of the room. The same screen works without
 * network, from what the device kept: the scan leaves with its own time.
 */
export function CheckInScreen({
  user,
  code,
  offline = false,
  classMode = false,
}: {
  user: string;
  /** Scanned with the phone's own camera, which opened this page. */
  code?: string;
  offline?: boolean;
  /** Goes on to the lesson: its course, its roll call, its lesson book. */
  classMode?: boolean;
}) {
  const t = useTranslations("teacherAttendance.checkIn");
  const locale = useLocale();
  const online = useOnline();
  const mounted = useMounted();
  const waiting = useWaitingScans(user);
  const [place, getPosition] = usePosition();
  const [step, setStep] = useState<"scan" | "locating" | "sending" | "done">("scan");
  const [shown, setShown] = useState<Shown | null>(null);
  const busy = useRef(false);
  /** The lesson that this scan opens. */
  const [door, setDoor] = useState<string | null>(null);

  /** Notes the check-in for the class mode, and opens it. */
  const enter = async (result: Shown) => {
    if (!classMode) return;
    const lesson = "lesson" in result ? result.lesson : currentLesson(user);
    if (!lesson) return;
    if ("lesson" in result) {
      savePresence(user, lesson, {
        status: result.status,
        time: result.time,
        lateMinutes: result.lateMinutes,
        doubtful: result.doubtful,
      });
    } else if (result.status === "kept") {
      // Without the page on this phone, there is nowhere to go.
      if (!(await opensOffline(locale))) return;
      savePresence(user, lesson, {
        status: "kept",
        time: new Date(result.at).toLocaleTimeString("fr", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Africa/Douala",
        }),
      });
    } else return;
    // A full load: the service worker answers when the network does not.
    const address = `/${locale}${classHref(lesson)}`;
    setDoor(address);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the service worker only answers full loads
    setTimeout(() => location.assign(address), ENTER_MS);
  };

  const finish = (result: Shown) => {
    setShown(result);
    setStep("done");
    const good = ["present", "already", "late", "kept"].includes(result.status);
    playTone(good ? "ok" : "refused", false);
  };

  const submit = async (scanned: string) => {
    if (busy.current) return;
    busy.current = true;
    // The time of the scan, not the one of the answer.
    const at = new Date();
    try {
      setStep("locating");
      const position = await getPosition();
      const scan = newScan(scanned, position, at);
      setStep("sending");
      const answer = await sendScan(user, scan);
      if (answer.status === "offline" || answer.status === "signed_out") {
        keepScan(user, scan);
        const result: Shown =
          answer.status === "offline"
            ? { status: "kept", at: scan.scannedAt }
            : answer;
        finish(result);
        void enter(result);
      } else {
        finish(answer);
        void enter(answer);
      }
    } finally {
      busy.current = false;
    }
  };

  const onRead = (text: string) => {
    if (busy.current || step !== "scan") return;
    const read = codeIn(text);
    if (read) void submit(read);
    else finish({ status: "unknown_code" });
  };

  const openedWith = useEffectEvent(() => {
    if (!code) return;
    // Opening the page again later must not check in again.
    history.replaceState(null, "", location.pathname);
    void submit(code);
  });
  useEffect(() => {
    // After the first render, so that a page left at once sends nothing.
    const timer = setTimeout(openedWith);
    return () => clearTimeout(timer);
  }, []);

  const sendWaiting = useEffectEvent(async () => {
    if (busy.current) return;
    const answers = await flushScans(user);
    // The first of two scans of the same lesson says more than "already".
    const last =
      answers.findLast((a) => a.status !== "already") ?? answers.at(-1);
    // Says how the scan kept a moment ago went.
    if (last && (shown?.status === "kept" || step === "scan")) finish(last);
  });
  useEffect(() => {
    const send = () => void sendWaiting();
    const first = setTimeout(send, 500);
    const timer = setInterval(send, RETRY_MS);
    window.addEventListener("online", send);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", send);
    };
  }, []);

  useEffect(() => {
    if (offline) return;
    prepareCheckIn(user, locale).catch(() => {});
    if (classMode) prepareBriefcase(user, locale).catch(() => {});
  }, [offline, classMode, user, locale]);

  return (
    <div className="lesson-book flex min-h-dvh flex-col bg-background">
      <header className="flex items-center gap-2 border-b bg-card px-3 py-2">
        <Button asChild variant="ghost" size="icon" className="size-11">
          {/* A full load: the page kept offline knows nothing else. */}
          <a href={`/${locale}/teacher-attendance/mine`} aria-label={t("close")}>
            <X className="size-5" />
          </a>
        </Button>
        <h1 className="text-lg font-bold">{t("title")}</h1>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4">
        {mounted && !online && <Notice tone="late">{t("offline")}</Notice>}
        {offline && mounted && online && (
          <Notice tone="ok">
            <p>{t("online")}</p>
            <a
              href={`/${locale}/teacher-attendance/check-in`}
              className="inline-flex min-h-11 items-center font-semibold underline"
            >
              {t("openOnline")}
            </a>
          </Notice>
        )}
        {waiting > 0 && (
          <p role="status" className="flex items-center gap-2 font-semibold">
            <CloudOff aria-hidden className="size-5 shrink-0" />
            {t("waiting", { count: waiting })}
          </p>
        )}

        {step === "scan" && !code && (
          <GateCamera
            autoStart
            intro={t("intro")}
            aim={t("aim")}
            className="h-[56dvh] min-h-80 rounded-lg"
            onRead={onRead}
          />
        )}
        {(step === "locating" || step === "sending" || (step === "scan" && code)) && (
          <div
            role="status"
            className="grid h-[56dvh] min-h-80 place-content-center justify-items-center gap-4 rounded-lg border bg-card p-6 text-center"
          >
            <LoaderCircle aria-hidden className="size-12 animate-spin text-brand-ink" />
            <p className="text-lg font-semibold">
              {t(step === "sending" ? "sending" : "locating")}
            </p>
          </div>
        )}
        {step === "done" && shown && (
          <>
            <Result shown={shown} />
            {door && (
              <Button asChild className="h-14">
                <a href={door}>
                  <DoorOpen />
                  {t("enter")}
                </a>
              </Button>
            )}
            {shown.status === "signed_out" ? (
              <Button asChild className="h-14">
                <a href={`/${locale}/login?expired=1`}>{t("signIn")}</a>
              </Button>
            ) : (
              <Button
                variant="outline"
                className="h-14"
                onClick={() => {
                  setShown(null);
                  setDoor(null);
                  setStep("scan");
                  // The camera comes back, not the code of the address.
                  if (code) location.assign(location.pathname);
                }}
              >
                <QrCode />
                {t("again")}
              </Button>
            )}
          </>
        )}

        {step !== "done" && (
          <p
            className={cn(
              "flex items-start gap-2",
              place === "off" ? "font-semibold" : "text-muted-foreground"
            )}
          >
            {place === "off" ? (
              <MapPinOff aria-hidden className="mt-0.5 size-5 shrink-0" />
            ) : (
              <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
            )}
            {t(
              place === "on"
                ? "positionOn"
                : place === "off"
                  ? "positionOff"
                  : "positionWait"
            )}
          </p>
        )}
      </main>
    </div>
  );
}

function Result({ shown }: { shown: Shown }) {
  const t = useTranslations("teacherAttendance.checkIn");
  const locale = useLocale();
  const { status } = shown;
  const good = status === "present" || status === "already";
  const notice = status === "late" || status === "kept";
  const Icon = good ? CircleCheck : notice ? Clock : CircleX;
  const describe = (l: CheckInLesson) =>
    [
      `${l.startTime} – ${l.endTime}`,
      localName(l.subject, locale),
      l.className,
      l.room,
    ]
      .filter(Boolean)
      .join(" · ");
  const time = (at: string) =>
    new Date(at).toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Douala",
    });

  const lines: string[] = [];
  if ("lesson" in shown) {
    lines.push(describe(shown.lesson), t("hint.at", { time: shown.time }));
    if (shown.lateMinutes) lines.push(t("hint.lateBy", { minutes: shown.lateMinutes }));
    if (shown.doubtful) lines.push(t("hint.doubtful"));
  } else if (status === "kept") {
    lines.push(t("hint.kept", { time: time(shown.at) }));
  } else if (status === "no_lesson") {
    lines.push(t("hint.no_lesson"));
    if (shown.next) {
      lines.push(
        t("hint.next", {
          start: shown.next.startTime,
          subject:
            localName(shown.next.subject, locale),
          className: shown.next.className,
        })
      );
    }
  } else if (status === "far") {
    lines.push(t("hint.far", { distance: metresText(shown.distance ?? 0, locale) }));
  } else if (status !== "offline" && status !== "present" && status !== "late" && status !== "already") {
    lines.push(t(`hint.${status}`));
  }

  return (
    <section
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg px-5 py-10 text-center text-white",
        good ? "bg-[#0b6e61]" : notice ? "bg-[#92400e]" : "bg-[#a3153a]"
      )}
    >
      <Icon aria-hidden className="size-16" />
      <h2 className="text-2xl font-bold">
        {t(`result.${status === "offline" ? "error" : status}`)}
      </h2>
      {lines.map((line) => (
        <p key={line} className="text-lg wrap-break-word">
          {line}
        </p>
      ))}
    </section>
  );
}
