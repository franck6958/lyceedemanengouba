"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import type { HolidayPeriod } from "@/lib/holidays";
import { holidaySchema, type HolidayValues } from "@/lib/validation/settings";
import { deleteHoliday, saveHoliday } from "./actions";
import { PublicHolidaysDialog, type PublicHolidayRow } from "./public-holidays-dialog";

type Holiday = HolidayPeriod & { nameFr: string; nameEn: string };

export function HolidaysManager({
  holidays,
  publicHolidays,
}: {
  holidays: Holiday[];
  /** Those of the school year that are not in the list yet. */
  publicHolidays: PublicHolidayRow[];
}) {
  const t = useTranslations("holidays");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [open, setOpen] = useState(false);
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
      const result = await saveHoliday(editing?.id ?? null, values);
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
      const result = await deleteHoliday(holiday.id);
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("deleted"));
    });
  };

  const day = (date: string) =>
    format.dateTime(new Date(date), { dateStyle: "medium", timeZone: "UTC" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="text-sm font-semibold">{t("title")}</h3>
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
        <p className="py-4 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {holidays.map((h) => (
            <li key={h.id} className="flex items-center gap-2 px-4 py-2.5">
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">{h.name}</span>
                <span className="block text-muted-foreground">
                  {h.start === h.end
                    ? day(h.start)
                    : t("period", { start: day(h.start), end: day(h.end) })}
                </span>
              </span>
              <Button
                size="icon"
                variant="ghost"
                disabled={isPending}
                aria-label={`${tCommon("edit")} : ${h.name}`}
                onClick={() => openForm(h)}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={isPending}
                aria-label={`${tCommon("delete")} : ${h.name}`}
                onClick={() => handleDelete(h)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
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
