"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, LoaderCircle, Send, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendExcuse } from "@/lib/absence-excuses-actions";
import { fitJpeg } from "@/lib/jpeg";
import {
  EXCUSE_MAX_BYTES,
  EXCUSE_MAX_LENGTH,
} from "@/lib/validation/absence-excuse";

/** Longest side of the certificate: enough to read it on a screen. */
const MAX_SIDE = 1600;

/** A parent explains one day of absence, or several with one certificate. */
export function ExcuseDialog({
  studentId,
  studentName,
  date,
  days,
}: {
  studentId: string;
  studentName: string;
  /** The day whose button was pressed. */
  date: string;
  /** Every day that can be explained. */
  days: string[];
}) {
  const t = useTranslations("portal.excuse");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState([date]);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const longDate = (day: string) =>
    format.dateTime(new Date(day), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const removePhoto = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  };

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      const blob = await fitJpeg(file, MAX_SIDE);
      if (blob.size > EXCUSE_MAX_BYTES) throw new Error("size");
      removePhoto();
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      toast.error(t("errors.photo"));
    } finally {
      setReading(false);
    }
  };

  const send = () => {
    if (reason.trim().length < 3) {
      toast.error(t("errors.reason"));
      return;
    }
    startTransition(async () => {
      const form = new FormData();
      form.set("studentId", studentId);
      form.set("reason", reason.trim());
      for (const day of chosen) form.append("days", day);
      if (photo) form.set("photo", photo.blob, "certificate.jpg");
      const result = await sendExcuse(form).catch(() => ({
        error: "invalid" as const,
      }));
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      toast.success(t("sent"));
      setOpen(false);
      removePhoto();
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          aria-label={t("explainDay", { date: longDate(date) })}
        >
          {t("explain")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("title", { name: studentName })}</DialogTitle>
          <DialogDescription>{t("hint")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          {days.length === 1 ? (
            <p className="text-sm font-semibold first-letter:uppercase">
              {longDate(date)}
            </p>
          ) : (
            <fieldset className="flex flex-col">
              <legend className="mb-1 text-sm font-medium">{t("days")}</legend>
              <div className="max-h-44 overflow-y-auto rounded-xl border px-3">
                {days.map((day) => (
                  <label
                    key={day}
                    className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm"
                  >
                    <Checkbox
                      checked={chosen.includes(day)}
                      onCheckedChange={(checked) =>
                        setChosen((prev) =>
                          checked === true
                            ? [...prev, day]
                            : prev.filter((d) => d !== day)
                        )
                      }
                    />
                    <span className="first-letter:uppercase">
                      {longDate(day)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="excuse-reason">{t("reason")}</Label>
            <Textarea
              id="excuse-reason"
              value={reason}
              maxLength={EXCUSE_MAX_LENGTH}
              rows={3}
              placeholder={t("reasonPlaceholder")}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">{t("photo")}</p>
            <input
              ref={input}
              type="file"
              accept="image/*"
              aria-label={t("photo")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void choosePhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {photo ? (
              <div className="relative self-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={t("photoAlt")}
                  className="max-h-48 max-w-full rounded-xl border"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="absolute top-2 right-2 bg-card"
                  aria-label={t("removePhoto")}
                  onClick={removePhoto}
                >
                  <X />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="self-start"
                disabled={reading}
                onClick={() => input.current?.click()}
              >
                {reading ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Camera />
                )}
                {t("addPhoto")}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">{t("photoHint")}</p>
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={isPending || reading || chosen.length === 0}
            >
              {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
              {t("send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
