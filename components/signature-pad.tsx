"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Eraser, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const INK = "#1b2a6b";

/** In fractions of the frame's width, so that turning the phone keeps it. */
type Point = { x: number; y: number };

function draw(canvas: HTMLCanvasElement, strokes: Point[][]) {
  const context = canvas.getContext("2d")!;
  const size = canvas.width;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = context.fillStyle = INK;
  context.lineCap = context.lineJoin = "round";
  // Bold enough to be seen once printed small.
  context.lineWidth = size / 85;
  for (const stroke of strokes) {
    const points = stroke.map(({ x, y }) => ({ x: x * size, y: y * size }));
    const [first] = points;
    const last = points[points.length - 1];
    context.beginPath();
    if (points.every((p) => p.x === first.x && p.y === first.y)) {
      // A dot, as on an "i".
      context.arc(first.x, first.y, context.lineWidth * 0.8, 0, 2 * Math.PI);
      context.fill();
      continue;
    }
    context.moveTo(first.x, first.y);
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      context.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    context.lineTo(last.x, last.y);
    context.stroke();
  }
}

/** A white frame to sign in, with a finger, a pen or the mouse. */
export function SignaturePad({
  open,
  onOpenChange,
  onSave,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (picture: Blob) => void;
  pending: boolean;
}) {
  const t = useTranslations("signatures");
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent
        className="max-w-[calc(100%-1rem)] p-4 sm:max-w-2xl sm:p-6"
        // A finger that leaves the frame must not lose the signature.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t("padTitle")}</DialogTitle>
          <DialogDescription>{t("padText")}</DialogDescription>
        </DialogHeader>
        <Frame onSave={onSave} pending={pending} />
      </DialogContent>
    </Dialog>
  );
}

function Frame({
  onSave,
  pending,
}: {
  onSave: (picture: Blob) => void;
  pending: boolean;
}) {
  const t = useTranslations("signatures");
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const pointer = useRef<number | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      const ratio = Math.max(2, window.devicePixelRatio || 1);
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      draw(element, strokes.current);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const pointOf = (event: { clientX: number; clientY: number }): Point => {
    const element = canvas.current!;
    const box = element.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.width,
    };
  };

  return (
    <>
      <div className="relative">
        <canvas
          ref={canvas}
          role="img"
          aria-label={t("padTitle")}
          className="block aspect-[8/5] max-h-[50dvh] w-full cursor-crosshair touch-none rounded-xl border-2 border-dashed bg-white select-none"
          onPointerDown={(event) => {
            // One finger at a time; the palm of the hand draws nothing.
            if (pending || pointer.current !== null || event.button !== 0) return;
            pointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            strokes.current.push([pointOf(event)]);
            draw(event.currentTarget, strokes.current);
            setEmpty(false);
          }}
          onPointerMove={(event) => {
            if (pointer.current !== event.pointerId) return;
            const moves = event.nativeEvent.getCoalescedEvents?.() ?? [];
            strokes.current
              .at(-1)!
              .push(...(moves.length ? moves : [event]).map(pointOf));
            draw(event.currentTarget, strokes.current);
          }}
          onPointerUp={(event) => {
            if (pointer.current === event.pointerId) pointer.current = null;
          }}
          onPointerCancel={(event) => {
            if (pointer.current === event.pointerId) pointer.current = null;
          }}
        />
        {empty && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 grid place-items-center text-lg text-zinc-400"
          >
            {t("padHere")}
          </span>
        )}
      </div>
      <DialogFooter className="flex-row justify-between sm:justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={empty || pending}
          onClick={() => {
            strokes.current = [];
            draw(canvas.current!, []);
            setEmpty(true);
          }}
        >
          <Eraser />
          {t("clear")}
        </Button>
        <Button
          type="button"
          disabled={empty || pending}
          onClick={() =>
            canvas.current!.toBlob((blob) => blob && onSave(blob), "image/png")
          }
        >
          {pending && <LoaderCircle className="animate-spin" />}
          {t("save")}
        </Button>
      </DialogFooter>
    </>
  );
}
