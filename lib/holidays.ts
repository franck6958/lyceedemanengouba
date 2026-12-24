import "server-only";
import { cache } from "react";
import { schoolToday } from "@/lib/attendance";
import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";

/** Days without lessons, both ends included, as YYYY-MM-DD. */
export type HolidayPeriod = {
  id: string;
  name: string;
  start: string;
  end: string;
};

/** The holidays under way and to come, soonest first. */
export const getUpcomingHolidays = cache(
  async (establishmentId: string): Promise<HolidayPeriod[]> => {
    const holidays = await prisma.holiday.findMany({
      where: { establishmentId, endDate: { gte: new Date(schoolToday()) } },
      orderBy: [{ startDate: "asc" }, { endDate: "asc" }],
    });
    return holidays.map((h) => ({
      id: h.id,
      name: h.name,
      start: formatDate(h.startDate),
      end: formatDate(h.endDate),
    }));
  }
);

export function holidayOn(holidays: HolidayPeriod[], date: string) {
  return holidays.find((h) => h.start <= date && date <= h.end) ?? null;
}
