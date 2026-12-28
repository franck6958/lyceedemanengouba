"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarPlus } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { useAttempt } from "@/components/use-attempt";
import type { PublicHoliday } from "@/lib/public-holidays";
import { addHolidays } from "./actions";

export type PublicHolidayRow = PublicHoliday & {
  nameFr: string;
  nameEn: string;
};

/** Public holidays missing from the list; the reader confirms before adding. */
export function PublicHolidaysDialog({
  holidays,
}: {
  holidays: PublicHolidayRow[];
}) {
  const t = useTranslations("holidays");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const rows = holidays.map((h) => {
    const id = `${h.key}-${h.date}`;
    return {
      ...h,
      id,
      name: t(`public.${h.key}`),
      date: dates[id] ?? h.date,
      // An estimated date is only added once someone has confirmed it.
      checked: checked[id] ?? !h.estimated,
    };
  });
  const selected = rows.filter((r) => r.checked);

  const submit = () => {
    startTransition(async () => {
      const result = await attempt(addHolidays(
        selected.map((r) => ({
          name: r.nameFr,
          name_en: r.nameEn,
          start_date: r.date,
          end_date: r.date,
        }))
      ));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
      } else {
        toast.success(t("publicAdded", { count: result.count }));
        setOpen(false);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <CalendarPlus className="size-4" />
          {t("publicButton")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("publicTitle")}</DialogTitle>
          <DialogDescription>{t("publicText")}</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-xl border">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Checkbox
                id={r.id}
                checked={r.checked}
                onCheckedChange={(value) =>
                  setChecked((all) => ({ ...all, [r.id]: value === true }))
                }
              />
              <label htmlFor={r.id} className="min-w-0 flex-1 basis-40 cursor-pointer text-sm">
                <span className="block font-semibold">{r.name}</span>
                <span className="block text-muted-foreground">
                  {r.estimated
                    ? t("publicEstimated")
                    : format.dateTime(new Date(r.date), {
                        dateStyle: "full",
                        timeZone: "UTC",
                      })}
                </span>
              </label>
              {r.estimated && (
                <Input
                  type="date"
                  required
                  value={r.date}
                  aria-label={`${t("publicDate")} : ${r.name}`}
                  onChange={(e) =>
                    setDates((all) => ({ ...all, [r.id]: e.target.value }))
                  }
                  className="w-40"
                />
              )}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button
            disabled={
              isPending || selected.length === 0 || selected.some((r) => !r.date)
            }
            onClick={submit}
          >
            {t("publicSubmit", { count: selected.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
