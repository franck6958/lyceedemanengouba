"use client";

import { useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import { cn } from "@/lib/utils";
import { REMINDER_INTERVALS } from "@/lib/validation/fees";
import { setFeeReminders } from "./actions";

/** Reminders sent on their own to the parents who are late. */
export function AutoReminders({
  every,
  before,
  lastRun,
  lastCount,
  canEdit,
}: {
  every: number | null;
  before: boolean;
  lastRun: Date | null;
  lastCount: number;
  canEdit: boolean;
}) {
  const t = useTranslations("feeReminders");
  const format = useFormatter();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const save = (nextEvery: number | null, nextBefore: boolean) =>
    startTransition(async () => {
      const result = await attempt(setFeeReminders(nextEvery, nextBefore));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t(nextEvery ? "turnedOn" : "turnedOff"));
    });

  return (
    <section className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
        <span
          aria-hidden
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-2xl",
            every ? "bg-success/10 text-success" : "chip-lavender"
          )}
        >
          <BellRing className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-bold tracking-tight">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">
            {every ? t("on", { days: every }) : t("off")}
            {every && lastRun && (
              <>
                {" "}
                {t("last", {
                  date: format.dateTime(lastRun, {
                    dateStyle: "long",
                    timeZone: "UTC",
                  }),
                  count: lastCount,
                })}
              </>
            )}
          </p>
        </div>
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {every && (
            <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
              <Checkbox
                checked={before}
                disabled={isPending}
                onCheckedChange={(checked) => save(every, checked === true)}
              />
              {t("before")}
            </label>
          )}
          <Select
            value={String(every ?? "off")}
            disabled={isPending}
            onValueChange={(value) =>
              save(value === "off" ? null : Number(value), before)
            }
          >
            <SelectTrigger aria-label={t("title")} className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="off">{t("choiceOff")}</SelectItem>
              {REMINDER_INTERVALS.map((days) => (
                <SelectItem key={days} value={String(days)}>
                  {t("choice", { days })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </section>
  );
}
