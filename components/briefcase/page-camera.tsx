"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, Check, Flashlight, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Problem = "denied" | "missing" | "failed";
/** Under this, small handwriting is hard to read: a real photo is asked for. */
const SHARP = 1600;

function problemOf(error: unknown): Problem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  return name === "NotFoundError" || name === "OverconstrainedError"
    ? "missing"
    : "failed";
}

type PhotoTaker = { takePhoto: () => Promise<Blob> };

async function shoot(video: HTMLVideoElement, track: MediaStreamTrack): Promise<Blob> {
  const Taker = (
    window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => PhotoTaker }
  ).ImageCapture;
  if (Math.max(video.videoWidth, video.videoHeight) < SHARP && Taker) {
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
    const photo = await Promise.race([
      new Taker(track).takePhoto().catch(() => null),
      late,
    ]);
    if (photo) return photo;
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
      "image/jpeg",
      0.92
    )
  );
}

/** Takes one page after the other without leaving the app. */
export function PageCamera({
  count,
  full,
  onShot,
  onPhone,
  onClose,
}: {
  /** Pages of the course so far, those being prepared included. */
  count: number;
  full: boolean;
  onShot: (photo: Blob) => void;
  /** Goes through the phone's own camera instead. */
  onPhone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("briefcase.camera");
  const video = useRef<HTMLVideoElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [torch, setTorch] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    const start = async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
        });
        stream = opened;
        const element = video.current;
        if (stopped || !element) {
          opened.getTracks().forEach((each) => each.stop());
          return;
        }
        element.srcObject = opened;
        await element.play();
        const [camera] = opened.getVideoTracks();
        camera.addEventListener("ended", () => {
          if (!stopped) setProblem("failed");
        });
        if (!stopped) setTrack(camera);
      } catch (error) {
        stream?.getTracks().forEach((each) => each.stop());
        if (!stopped) setProblem(problemOf(error));
      }
    };
    void start();
    panel.current?.focus();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((each) => each.stop());
    };
  }, []);

  const take = async () => {
    if (!track || !video.current || busy || full) return;
    setBusy(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 120);
    try {
      onShot(await shoot(video.current, track));
      navigator.vibrate?.(30);
    } catch {
      setProblem("failed");
    }
    setBusy(false);
  };
  const canLight =
    !!track &&
    !!(track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t("title")}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none"
    >
      <div className="flex items-center justify-between gap-3 p-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-white hover:bg-white/15 hover:text-white"
          aria-label={t("close")}
          onClick={onClose}
        >
          <X className="size-6" />
        </Button>
        <p role="status" className="font-semibold">
          {t("count", { count })}
        </p>
        {canLight ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-pressed={torch}
            aria-label={t("light")}
            className={cn(
              "size-11 text-white hover:bg-white/15 hover:text-white",
              torch && "bg-white/25"
            )}
            onClick={() => {
              void track
                ?.applyConstraints({
                  advanced: [{ torch: !torch } as MediaTrackConstraintSet],
                })
                .then(() => setTorch(!torch))
                .catch(() => {});
            }}
          >
            <Flashlight className="size-5" />
          </Button>
        ) : (
          <span className="size-11" />
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        {problem ? (
          <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-4 px-6 text-center text-sm">
            <p role="alert">{t(problem)}</p>
            <Button type="button" onClick={onPhone}>
              <Camera aria-hidden />
              {t("usePhone")}
            </Button>
          </div>
        ) : (
          <>
            <video
              ref={video}
              muted
              playsInline
              className="size-full object-contain"
            />
            {!track && (
              <LoaderCircle
                aria-hidden
                className="absolute top-1/2 left-1/2 size-8 -translate-1/2 animate-spin"
              />
            )}
            {flash && <span aria-hidden className="absolute inset-0 bg-white/70" />}
            <p className="pointer-events-none absolute inset-x-0 bottom-3 px-6 text-center text-sm drop-shadow-[0_1px_3px_rgb(0_0_0)]">
              {full ? t("full") : t("aim")}
            </p>
          </>
        )}
      </div>
      <div className="grid grid-cols-3 items-center px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <span />
        <button
          type="button"
          disabled={!track || busy || full || !!problem}
          onClick={() => void take()}
          aria-label={t("take")}
          className="mx-auto grid size-18 place-items-center rounded-full border-4 border-white outline-none focus-visible:ring-4 focus-visible:ring-primary disabled:opacity-40"
        >
          <span className="size-14 rounded-full bg-white" />
        </button>
        <Button
          type="button"
          disabled={count === 0}
          onClick={onClose}
          className="ms-auto"
        >
          <Check aria-hidden />
          {t("done")}
        </Button>
      </div>
    </div>
  );
}
