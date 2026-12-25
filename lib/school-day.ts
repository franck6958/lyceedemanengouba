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
        // When the day starts for this class.
        lessons: {
          where: { dayOfWeek: date.getUTCDay() },
          select: { startTime: true },
          orderBy: { startTime: "asc" },
          take: 1,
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
        hasLessons: !holiday && c.lessons.length > 0,
        start: c.lessons[0]?.startTime ?? null,
        done: taken.length > 0,
        absent: taken.find((r) => !r.present)?._count ?? 0,
        present: taken.find((r) => r.present)?._count ?? 0,
      };
    })
    .filter((c) => c.hasLessons || c.done);

  return {
    date: today,
    holiday,
    classes: rollCalls,
    done: rollCalls.filter((c) => c.done).length,
    absent: rollCalls.reduce((sum, c) => sum + c.absent, 0),
    present: rollCalls.reduce((sum, c) => sum + c.present, 0),
  };
}
