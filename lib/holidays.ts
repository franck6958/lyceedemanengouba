import "server-only";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { schoolToday } from "@/lib/attendance";
import { formatDate } from "@/lib/format";
import { localName } from "@/lib/names";
import { prisma } from "@/lib/prisma";

/** Days without lessons, both ends included, as YYYY-MM-DD. */
export type HolidayPeriod = {
  id: string;
  /** In the reader's language when it has been translated. */
  name: string;
  start: string;
  end: string;
};

/** The name of a holiday in the reader's language, French by default. */
export const holidayName = (
  holiday: { name: string; nameEn: string | null },
  locale: string
) => localName({ nameFr: holiday.name, nameEn: holiday.nameEn }, locale);

/** The holidays under way and to come, soonest first. */
export const getUpcomingHolidays = cache(
  async (establishmentId: string): Promise<HolidayPeriod[]> => {
    const locale = await getLocale();
    const holidays = await prisma.holiday.findMany({
      where: { establishmentId, endDate: { gte: new Date(schoolToday()) } },
      orderBy: [{ startDate: "asc" }, { endDate: "asc" }],
    });
    return holidays.map((h) => ({
      id: h.id,
      name: holidayName(h, locale),
      start: formatDate(h.startDate),
      end: formatDate(h.endDate),
    }));
  }
);

export function holidayOn(holidays: HolidayPeriod[], date: string) {
  return holidays.find((h) => h.start <= date && date <= h.end) ?? null;
}
