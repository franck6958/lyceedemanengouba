"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import { addMonths, isMonth } from "@/lib/month";

export function MonthPicker({ month, max }: { month: string; max: string }) {
  const t = useTranslations("teacherAttendance.report");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const go = (value: string) => {
    if (isMonth(value) && value <= max) {
      startTransition(() => router.replace(`${pathname}?month=${value}`));
    }
  };
  return (
    <div className="flex items-center gap-2" aria-busy={isPending}>
      <Button
        variant="outline"
        size="icon"
        className="size-11"
        aria-label={t("previousMonth")}
        onClick={() => go(addMonths(month, -1))}
      >
        <ChevronLeft />
      </Button>
      <Input
        key={month}
        type="month"
        aria-label={t("month")}
        className="w-44"
        defaultValue={month}
        max={max}
        onChange={(e) => go(e.target.value)}
      />
      <Button
        variant="outline"
        size="icon"
        className="size-11"
        aria-label={t("nextMonth")}
        disabled={month >= max}
        onClick={() => go(addMonths(month, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
