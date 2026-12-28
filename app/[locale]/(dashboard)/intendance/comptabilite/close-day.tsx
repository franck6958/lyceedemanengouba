"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Lock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { closeDay } from "../actions";
import { Field, Summary, wholeNumber } from "./form-parts";

/** The cash is counted first; the difference with the books shows next, and has
 *  to be explained. */
export function CloseDay({
  expected,
  days,
}: {
  expected: number;
  days: { day: string; label: string }[];
}) {
  const t = useTranslations("accounting");
  const tPayment = useTranslations("intendance.payment");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(days[0].day);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [review, setReview] = useState(false);
  const [isPending, startTransition] = useTransition();
  const counted = wholeNumber(value);
  const valid = counted !== null && counted >= 0;
  const gap = (counted ?? 0) - expected;
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const save = () =>
    startTransition(async () => {
      let result;
      try {
        result = await closeDay({
          day,
          counted: counted!,
          expected,
          note: note.trim() || undefined,
        });
      } catch {
        toast.error(t("noAnswer"));
        return;
      }
      if ("error" in result) {
        toast.error(t(result.error === "changed" ? "changed" : "error"));
        if (result.error === "changed") setReview(false);
        return;
      }
      toast.success(t("dayClosed"));
      setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        if (next) {
          setDay(days[0].day);
          setValue("");
          setNote("");
          setReview(false);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Lock className="size-4" />
          {t("close")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {review ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("closeConfirm")}</DialogTitle>
              <DialogDescription>{t("closeFinal")}</DialogDescription>
            </DialogHeader>
            <Summary
              rows={[
                [t("day"), days.find((d) => d.day === day)?.label ?? day],
                [t("expected"), money(expected)],
                [t("counted"), money(counted!)],
                [t("gap"), `${gap > 0 ? "+" : ""}${money(gap)}`],
              ]}
            />
            {gap !== 0 && (
              <>
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
                >
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {t(gap > 0 ? "gapOver" : "gapShort", { amount: money(Math.abs(gap)) })}
                </p>
                <Field id="closing-note" label={t("gapNote")}>
                  <Textarea
                    id="closing-note"
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
              </>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={() => setReview(false)}>
                {tPayment("back")}
              </Button>
              <Button disabled={isPending || (gap !== 0 && !note.trim())} onClick={save}>
                {t("close")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) setReview(true);
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("close")}</DialogTitle>
              <DialogDescription>{t("closeHint")}</DialogDescription>
            </DialogHeader>
            {days.length > 1 && (
              <Field id="closing-day" label={t("day")}>
                <Select value={day} onValueChange={setDay}>
                  <SelectTrigger id="closing-day" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {days.map((d) => (
                      <SelectItem key={d.day} value={d.day}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field id="closing-counted" label={t("countedLabel")}>
              <Input
                id="closing-counted"
                type="number"
                inputMode="numeric"
                min={0}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={!valid}>
                {tPayment("check")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
