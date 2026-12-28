import "server-only";
import { getTranslations } from "next-intl/server";
import { schoolToday } from "@/lib/attendance";
import { monthPeriod } from "@/lib/finance/period";
import { addMonths } from "@/lib/month";
import { prisma } from "@/lib/prisma";

/** Today, this month, the last one, and the school year. */
export async function usualPeriods(establishmentId: string) {
  const today = schoolToday();
  const month = today.slice(0, 7);
  const [t, year] = await Promise.all([
    getTranslations("accounting.usual"),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { label: true, startDate: true, endDate: true },
    }),
  ]);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return [
    { label: t("today"), period: { from: today, to: today } },
    { label: t("month"), period: monthPeriod(month) },
    { label: t("lastMonth"), period: monthPeriod(addMonths(month, -1)) },
    ...(year
      ? [
          {
            label: t("year", { year: year.label }),
            period: { from: iso(year.startDate), to: iso(year.endDate) },
          },
        ]
      : []),
  ];
}
