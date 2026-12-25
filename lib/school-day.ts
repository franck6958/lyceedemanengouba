import "server-only";
import { schoolTime, schoolToday } from "@/lib/attendance";
import { rollCallProgress } from "@/lib/day-attendance";
import { getUpcomingHolidays, holidayOn } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";

/**
 * Today's roll call, class by class: the classes with lessons today, and any
 * other whose roll call was taken anyway. No lesson counts on a holiday.
 */
export async function getRollCallsOfTheDay(establishmentId: string) {
  const today = schoolToday();
  const date = new Date(today);
  const now = schoolTime(new Date());
  const [classes, records, holidays] = await Promise.all([
    prisma.class.findMany({
      where: { establishmentId, schoolYear: { isCurrent: true } },
      select: {
        id: true,
        name: true,
        lessons: {
          where: { dayOfWeek: date.getUTCDay() },
          select: {
            startTime: true,
            endTime: true,
            subjectId: true,
            staffId: true,
          },
          orderBy: { startTime: "asc" },
        },
        lessonRollCalls: { where: { date }, select: { startTime: true } },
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
      const progress = rollCallProgress({
        lessons: holiday ? [] : c.lessons,
        calls: c.lessonRollCalls.map((r) => r.startTime),
        recorded: taken.length > 0,
        now,
      });
      return {
        id: c.id,
        name: c.name,
        hasLessons: !holiday && c.lessons.length > 0,
        /** Of the first lesson still without a roll call. */
        start: progress.next ?? c.lessons[0]?.startTime ?? null,
        /** Every lesson started so far has its roll call. */
        done: progress.done,
        absent: taken.find((r) => !r.present)?._count ?? 0,
        present: taken.find((r) => r.present)?._count ?? 0,
      };
    })
    .filter((c) => c.hasLessons || c.present + c.absent > 0);

  return {
    date: today,
    holiday,
    classes: rollCalls,
    done: rollCalls.filter((c) => c.done).length,
    absent: rollCalls.reduce((sum, c) => sum + c.absent, 0),
    present: rollCalls.reduce((sum, c) => sum + c.present, 0),
  };
}
