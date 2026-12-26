"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileText, LoaderCircle, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Field, Select } from "@/components/lesson-book/ui";
import {
  useRun,
  type AttendanceError,
} from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { fitJpeg } from "@/lib/jpeg";
import { REASONS } from "@/lib/teacher-attendance/rules";
import { PROOF_MAX_BYTES, TEXT_MAX } from "@/lib/validation/teacher-attendance";

/** Longest side of a photographed certificate: enough to read it. */
const MAX_SIDE = 1800;

/** Explains lessons already missed, or announces an absence to come. */
export function ExcuseForm({
  lessons,
  today,
  onClose,
  onSent,
}: {
  /** Ids of the lessons to explain; null to announce. */
  lessons: string[] | null;
  today: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const t = useTranslations("teacherAttendance");
  const router = useRouter();
  const [isPending, run] = useRun();
  const [proof, setProof] = useState<{ blob: Blob; name: string } | null>(null);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    setReading(true);
    try {
      const isPdf =
        chosen.type === "application/pdf" || /\.pdf$/i.test(chosen.name);
      const blob = isPdf ? chosen : await fitJpeg(chosen, MAX_SIDE);
      if (blob.size > PROOF_MAX_BYTES) throw new Error("size");
      setProof({ blob, name: chosen.name });
    } catch {
      toast.error(t("errors.proof"));
    } finally {
      setReading(false);
    }
  };

  const submit = (form: FormData) => {
    // Explaining a lesson takes a proof; announcing one may come before it.
    if (lessons && !proof) {
      toast.error(t("errors.proof_required"));
      return;
    }
    const body = new FormData();
    body.set("reason", String(form.get("reason")));
    body.set("comment", String(form.get("comment") ?? ""));
    if (lessons) for (const id of lessons) body.append("lessons", id);
    else {
      body.set("startsAt", String(form.get("startsAt")));
      body.set("endsAt", String(form.get("endsAt")));
    }
    if (proof) body.set("proof", proof.blob, "proof");
    run(
      async () => {
        const response = await fetch("/api/teacher-attendance/excuses", {
          method: "POST",
          body,
        });
        if (response.status >= 500) return { error: "network" };
        return (await response.json()) as { ok: true } | { error: AttendanceError };
      },
      t("form.sent"),
      () => {
        onSent();
        router.refresh();
      }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {lessons
              ? t("form.explainTitle", { count: lessons.length })
              : t("form.announceTitle")}
          </DialogTitle>
          <DialogDescription>{t("form.announceHint")}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          {!lessons && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("form.from")}>
                <Input
                  name="startsAt"
                  type="datetime-local"
                  required
                  min={`${today}T00:00`}
                />
              </Field>
              <Field label={t("form.to")}>
                <Input
                  name="endsAt"
                  type="datetime-local"
                  required
                  min={`${today}T00:00`}
                />
              </Field>
            </div>
          )}
          <Field label={t("form.reason")}>
            <Select name="reason" required defaultValue="">
              <option value="" disabled>
                {t("form.choose")}
              </option>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`reasons.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("form.comment")}>
            <Textarea name="comment" rows={3} maxLength={TEXT_MAX} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">
              {t(lessons ? "form.proof" : "form.proofOptional")}
            </p>
            <input
              ref={file}
              type="file"
              accept="image/*,application/pdf"
              aria-label={t("form.proof")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {proof ? (
              <div className="flex items-center gap-2 rounded-lg border px-3 py-1.5">
                <FileText aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{proof.name}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t("form.removeProof")}
                  onClick={() => setProof(null)}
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
                onClick={() => file.current?.click()}
              >
                {reading ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Paperclip />
                )}
                {t("form.addProof")}
              </Button>
            )}
            <p className="text-sm text-muted-foreground">{t("form.proofHint")}</p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending || reading}>
              {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
              {t("form.send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
