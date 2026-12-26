import "server-only";
import { prisma } from "@/lib/prisma";
import { ABSENT } from "@/lib/teacher-attendance/rules";
import type { Occurrence } from "./rules";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Who was there: the roll call of that lesson. The day's own only counts when
 *  no lesson was called that day, as it says who missed all of them. */
export async function getRoll(
  classId: string,
  slot: { date: string; startTime: string; endTime: string }
) {
  const day = { classId, date: new Date(slot.date) };
  const calls = await prisma.lessonRollCall.findMany({
    where: day,
    select: { startTime: true, endTime: true, entries: { select: { present: true } } },
    orderBy: { startTime: "asc" },
  });
  const entries =
    calls.length > 0
      ? calls.find(
          (c) => c.startTime < slot.endTime && slot.startTime < c.endTime
        )?.entries
      : await prisma.attendanceRecord.findMany({
          where: day,
          select: { present: true },
        });
  if (!entries?.length) return null;
  return {
    enrolled: entries.length,
    absent: entries.filter((e) => !e.present).length,
  };
}

/** Tells which lessons were not given: called without their teacher, or found
 *  so by the attendance of teachers. */
export async function getMissedLessons(
  establishmentId: string,
  range: { from: string; to: string },
  classId?: string
) {
  const where = {
    date: { gte: new Date(range.from), lte: new Date(range.to) },
    class: { establishmentId },
    ...(classId ? { classId } : {}),
  };
  const [calls, sessions] = await Promise.all([
    prisma.lessonRollCall.findMany({
      where: { ...where, teacherAbsent: true },
      select: { classId: true, date: true, startTime: true, teacherId: true },
    }),
    prisma.teacherSession.findMany({
      where: { ...where, status: { in: ABSENT } },
      select: { classId: true, date: true, startTime: true, staffId: true },
    }),
  ]);
  const missed = [
    ...calls,
    ...sessions.map(({ staffId, ...s }) => ({ ...s, teacherId: staffId })),
  ];
  return (o: Occurrence) =>
    missed.some(
      (c) =>
        c.classId === o.classId &&
        iso(c.date) === o.date &&
        o.startTime <= c.startTime &&
        c.startTime < o.endTime &&
        (!c.teacherId || !o.staffId || c.teacherId === o.staffId)
    );
}
