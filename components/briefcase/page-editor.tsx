"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  RotateCw,
  Scan,
  Sun,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { DraftPage } from "@/lib/briefcase/device";
import type { Framing } from "@/lib/briefcase/pictures";
import { isConvex, type Quad } from "@/lib/briefcase/scan";
import { useObjectUrl } from "./use-object-url";

const WHOLE: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
const CORNERS = ["topLeft", "topRight", "bottomRight", "bottomLeft"] as const;
const STEP = 0.01;
const within = (n: number) => Math.min(1, Math.max(0, n));

/** One page: its corners, its direction, its light, its place. */
export function PageEditor({
  page,
  position,
  total,
  onApply,
  onMove,
  onDelete,
  onClose,
}: {
  page: DraftPage;
  position: number;
  total: number;
  onApply: (framing: Framing) => Promise<void>;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("briefcase");
  const source = useObjectUrl(page.source);
  const frame = useRef<HTMLDivElement>(null);
  const [quad, setQuad] = useState<Quad>(page.quad ?? WHOLE);
  const [turn, setTurn] = useState(page.turn);
  const [clean, setClean] = useState(page.clean);
  const [held, setHeld] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const heldRef = useRef<number | null>(null);

  const place = (corner: number, x: number, y: number) =>
    setQuad((q) => {
      const next = q.map((p, i) =>
        i === corner ? { x: within(x), y: within(y) } : p
      ) as Quad;
      // Corners that cross would fold the page over.
      return isConvex(next) ? next : q;
    });

  // Listened to on the whole window: a finger easily leaves a corner.
  useEffect(() => {
    if (held === null) return;
    const move = (e: PointerEvent) => {
      const box = frame.current?.getBoundingClientRect();
      if (!box || heldRef.current === null) return;
      place(
        heldRef.current,
        (e.clientX - box.left) / box.width,
        (e.clientY - box.top) / box.height
      );
    };
    const drop = () => {
      heldRef.current = null;
      setHeld(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
    };
  }, [held]);

  const whole = quad.every((p, i) => p.x === WHOLE[i].x && p.y === WHOLE[i].y);
  const apply = async () => {
    setBusy(true);
    await onApply({ quad: whole ? null : quad, turn: turn % 4, clean });
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[96dvh] gap-4 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("pageOf", { page: position, total })}</DialogTitle>
          <DialogDescription>{t("cornersHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center rounded-xl bg-muted p-5">
          <div ref={frame} dir="ltr" className="relative inline-block touch-none select-none">
            {source && (
              // A picture that is still in the browser.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={source}
                alt={t("pageOf", { page: position, total })}
                draggable={false}
                className="block max-h-[50dvh] w-auto max-w-full"
              />
            )}
            <svg
              aria-hidden
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full"
            >
              <path
                fillRule="evenodd"
                d={`M0 0H1V1H0ZM${quad.map((p) => `${p.x} ${p.y}`).join("L")}Z`}
                className="fill-black/45"
              />
              <polygon
                points={quad.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                vectorEffect="non-scaling-stroke"
                className="stroke-primary stroke-2"
              />
            </svg>
            {quad.map((p, i) => (
              <button
                key={CORNERS[i]}
                type="button"
                aria-label={t(`corners.${CORNERS[i]}`)}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.focus();
                  heldRef.current = i;
                  setHeld(i);
                }}
                onKeyDown={(e) => {
                  const by = {
                    ArrowLeft: [-STEP, 0],
                    ArrowRight: [STEP, 0],
                    ArrowUp: [0, -STEP],
                    ArrowDown: [0, STEP],
                  }[e.key];
                  if (!by) return;
                  e.preventDefault();
                  place(i, p.x + by[0], p.y + by[1]);
                }}
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                className="absolute grid size-11 -translate-1/2 touch-none place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <span
                  className={`rounded-full border-[3px] border-white bg-brand-ink shadow-md ${held === i ? "size-7" : "size-5"}`}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setTurn((n) => n + 1)}>
            <RotateCw aria-hidden />
            {t("turn")}
            {turn % 4 !== 0 && <span className="tabular-nums">{(turn % 4) * 90}°</span>}
          </Button>
          <Button type="button" variant="outline" disabled={whole} onClick={() => setQuad(WHOLE)}>
            <Scan aria-hidden />
            {t("wholePhoto")}
          </Button>
          <div className="flex min-h-11 items-center gap-2 px-1">
            <Sun aria-hidden className="size-4 text-muted-foreground" />
            <Label htmlFor="page-clean">{t("whitePaper")}</Label>
            <Switch id="page-clean" checked={clean} onCheckedChange={setClean} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={position === 1 || busy} onClick={() => onMove(-1)}>
            <ArrowLeft aria-hidden className="rtl:rotate-180" />
            {t("moveBefore")}
          </Button>
          <Button type="button" variant="outline" disabled={position === total || busy} onClick={() => onMove(1)}>
            {t("moveAfter")}
            <ArrowRight aria-hidden className="rtl:rotate-180" />
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={onDelete} className="sm:ms-auto">
            <Trash2 aria-hidden />
            {t("deletePage")}
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void apply()}>
            {busy && <LoaderCircle aria-hidden className="animate-spin" />}
            {t("apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
