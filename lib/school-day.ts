import "server-only";
import { schoolToday } from "@/lib/attendance";
import { getUpcomingHolidays, holidayOn } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";

/**
 * Today's roll call, class by class: the classes with lessons today, and any
 * other whose roll call was taken anyway. No lesson counts on a holiday.
 */
export async function getRollCallsOfTheDay(establishmentId: string) {
  const today = schoolToday();
  const date = new Date(today);
  const [classes, records, holidays] = await Promise.all([
    prisma.class.findMany({
      where: { establishmentId, schoolYear: { isCurrent: true } },
      select: {
        id: true,
        name: true,
        _count: {
          select: { lessons: { where: { dayOfWeek: date.getUTCDay() } } },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["classId", "present"],
      where: { date, class: { establishmentId } },
      _count: true,
    }),
    getUpcomingHolidays(establishmentId),
  ]);
  const holiday = holidayOn(holidays, today);

  const rollCalls = classes
    .map((c) => {
      const taken = records.filter((r) => r.classId === c.id);
      return {
        id: c.id,
        name: c.name,
        hasLessons: !holiday && c._count.lessons > 0,
        done: taken.length > 0,
        absent: taken.find((r) => !r.present)?._count ?? 0,
      };
    })
    .filter((c) => c.hasLessons || c.done);

  return {
    date: today,
    holiday,
    classes: rollCalls,
    done: rollCalls.filter((c) => c.done).length,
    absent: rollCalls.reduce((sum, c) => sum + c.absent, 0),
  };
}
