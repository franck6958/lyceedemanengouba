"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import type { HolidayPeriod } from "@/lib/holidays";
import { holidaySchema, type HolidayValues } from "@/lib/validation/settings";
import { deleteHoliday, saveHoliday } from "./actions";
import { HolidayCard } from "./holiday-card";
import { PublicHolidaysDialog, type PublicHolidayRow } from "./public-holidays-dialog";

type Holiday = HolidayPeriod & { nameFr: string; nameEn: string };

export function HolidaysManager({
  holidays,
  publicHolidays,
  today,
}: {
  holidays: Holiday[];
  /** At the school, as YYYY-MM-DD. */
  today: string;
  /** Those of the school year that are not in the list yet. */
  publicHolidays: PublicHolidayRow[];
}) {
  const t = useTranslations("holidays");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<HolidayValues>({ resolver: zodResolver(holidaySchema) });

  const openForm = (holiday: Holiday | null) => {
    setEditing(holiday);
    reset({
      name: holiday?.nameFr ?? "",
      name_en: holiday?.nameEn ?? "",
      start_date: holiday?.start ?? "",
      end_date: holiday?.end ?? "",
    });
    setOpen(true);
  };

  const onSubmit = (values: HolidayValues) => {
    startTransition(async () => {
      const result = await attempt(saveHoliday(editing?.id ?? null, values));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
      } else {
        toast.success(t("saved"));
        setOpen(false);
      }
    });
  };

  const handleDelete = async (holiday: Holiday) => {
    const ok = await confirm({
      title: t("deleteTitle", { name: holiday.name }),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
      icon: Trash2,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(deleteHoliday(holiday.id));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("deleted"));
    });
  };

  // The list is in order: this one is under way, or the next to come.
  const featured = holidays.find((h) => h.end >= today)?.id;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="flex items-center gap-2 font-bold tracking-tight">
            {t("title")}
            {holidays.length > 0 && (
              <Badge className="tabular-nums">{holidays.length}</Badge>
            )}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {publicHolidays.length > 0 && (
            <PublicHolidaysDialog holidays={publicHolidays} />
          )}
          <Button size="sm" variant="outline" onClick={() => openForm(null)}>
            <Plus className="size-4" />
            {t("new")}
          </Button>
        </div>
      </div>

      {holidays.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center">
          <span
            aria-hidden
            className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-ink"
          >
            <CalendarOff className="size-6" />
          </span>
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {holidays.map((h) => (
            <HolidayCard
              key={h.id}
              holiday={h}
              today={today}
              featured={h.id === featured}
              disabled={isPending}
              onEdit={() => openForm(h)}
              onDelete={() => handleDelete(h)}
            />
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(editing ? "edit" : "new")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="holiday_name">{t("name")}</Label>
              <Input
                id="holiday_name"
                placeholder={t("namePlaceholder")}
                maxLength={80}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-sm text-destructive">
                  {tCommon("requiredField")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="holiday_name_en">{t("nameEn")}</Label>
              <Input
                id="holiday_name_en"
                placeholder={t("nameEnPlaceholder")}
                maxLength={80}
                aria-describedby="holiday_name_en_hint"
                {...register("name_en")}
              />
              <p
                id="holiday_name_en_hint"
                className="text-xs text-muted-foreground"
              >
                {t("nameEnHint")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="holiday_start">{t("start")}</Label>
                <Input
                  id="holiday_start"
                  type="date"
                  {...register("start_date")}
                />
                {errors.start_date && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="holiday_end">{t("end")}</Label>
                <Input
                  id="holiday_end"
                  type="date"
                  {...register("end_date")}
                />
                {errors.end_date && (
                  <p className="text-sm text-destructive">
                    {errors.end_date.type === "custom"
                      ? t("endBeforeStart")
                      : tCommon("requiredField")}
                  </p>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("datesHint")}</p>
            <DialogFooter>
              <Button type="submit" disabled={isPending}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
