"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, Flashlight, LoaderCircle, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { unlockSound } from "./gate-sound";
import { createQrReader } from "./qr-reader";

/** Pause between two looks at the picture. */
const EVERY_MS = 120;

type Problem = "denied" | "missing" | "failed";

function problemOf(error: unknown): Problem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  return name === "NotFoundError" || name === "OverconstrainedError"
    ? "missing"
    : "failed";
}

export function GateCamera({
  className,
  intro,
  aim,
  autoStart = false,
  onRead,
}: {
  className?: string;
  /** What to show the camera, when it is not a school card. */
  intro?: string;
  aim?: string;
  /** Asks for the camera at once: the page is only there for it. */
  autoStart?: boolean;
  /** Called again and again while a code stays in front of the camera. */
  onRead: (text: string) => void;
}) {
  const t = useTranslations("gate");
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"off" | "starting" | "on">(
    autoStart ? "starting" : "off"
  );
  const [problem, setProblem] = useState<Problem | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [torch, setTorch] = useState(false);
  const read = useEffectEvent(onRead);
  const active = state !== "off";

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let awake: WakeLockSentinel | null = null;

    // The screen stays on; the browser lets go of this in the background.
    const stayAwake = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      const lock = await navigator.wakeLock?.request("screen").catch(() => null);
      if (stopped) lock?.release().catch(() => {});
      else awake = lock ?? null;
    };

    const start = async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        const [opened, reader] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          }),
          createQrReader(),
        ]);
        stream = opened;
        const element = video.current;
        if (stopped || !element) {
          opened.getTracks().forEach((each) => each.stop());
          return;
        }
        element.srcObject = opened;
        await element.play();
        if (stopped) return;
        const [camera] = opened.getVideoTracks();
        // Another app took the camera, or it was unplugged.
        camera.addEventListener("ended", () => {
          if (stopped) return;
          setProblem("failed");
          setState("off");
        });
        setTrack(camera);
        setState("on");
        void stayAwake();

        const look = async () => {
          if (stopped) return;
          if (document.visibilityState === "visible") {
            const text = await reader(element).catch(() => null);
            if (text && !stopped) read(text);
          }
          timer = setTimeout(look, EVERY_MS);
        };
        void look();
      } catch (error) {
        stream?.getTracks().forEach((each) => each.stop());
        if (stopped) return;
        setProblem(problemOf(error));
        setState("off");
      }
    };
    void start();
    document.addEventListener("visibilitychange", stayAwake);

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", stayAwake);
      stream?.getTracks().forEach((each) => each.stop());
      awake?.release().catch(() => {});
    };
  }, [active]);

  const hasTorch =
    state === "on" &&
    !!(
      track?.getCapabilities?.() as
        | (MediaTrackCapabilities & { torch?: boolean })
        | undefined
    )?.torch;

  const switchTorch = async () => {
    try {
      await track?.applyConstraints({
        advanced: [{ torch: !torch } as MediaTrackConstraintSet],
      });
      setTorch(!torch);
    } catch {}
  };

  return (
    <section
      className={cn(
        "relative grid place-items-center overflow-hidden rounded-3xl bg-hero text-white shadow-md",
        className
      )}
    >
      <video
        ref={video}
        muted
        playsInline
        aria-hidden
        className={cn(
          "absolute inset-0 size-full object-cover",
          state !== "on" && "invisible"
        )}
      />
      {state === "on" ? (
        <>
          <div
            aria-hidden
            className="relative aspect-square h-[70%] max-w-[80%] rounded-3xl border-4 border-white/90 shadow-[0_0_0_100vmax_rgb(16_17_27/45%)]"
          >
            <span className="gate-beam absolute inset-x-4 top-1/2 h-0.5 rounded-full bg-[#2dd4bf]" />
          </div>
          <p className="absolute bottom-3 rounded-full bg-black/60 px-4 py-1.5 text-sm font-semibold">
            {aim ?? t("aim")}
          </p>
          {hasTorch && (
            <button
              type="button"
              aria-pressed={torch}
              aria-label={t("torch")}
              title={t("torch")}
              onClick={() => void switchTorch()}
              className={cn(
                "absolute top-3 right-3 grid size-12 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-white",
                torch ? "bg-white text-[#34248a]" : "bg-black/60"
              )}
            >
              <Flashlight className="size-5" />
            </button>
          )}
        </>
      ) : (
        <div className="relative flex max-w-sm flex-col items-center gap-4 p-6 text-center">
          {problem ? (
            <VideoOff aria-hidden className="size-10" />
          ) : (
            <Camera aria-hidden className="size-10" />
          )}
          <p role={problem ? "alert" : undefined} className="text-sm">
            {problem ? t(`camera.${problem}`) : (intro ?? t("intro"))}
          </p>
          <Button
            size="lg"
            disabled={state === "starting"}
            onClick={() => {
              unlockSound();
              setProblem(null);
              setTorch(false);
              setState("starting");
            }}
          >
            {state === "starting" ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <Camera />
            )}
            {t(state === "starting" ? "starting" : "open")}
          </Button>
        </div>
      )}
    </section>
  );
}
