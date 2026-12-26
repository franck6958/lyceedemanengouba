import "server-only";
import { type HolidayPeriod, holidayOn } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";
import { localName } from "@/lib/names";

export type LessonView = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string | null;
  room: string | null;
};

const localizeSubject = (
  subject: { nameFr: string; nameEn: string },
  locale: string
) => localName(subject, locale);

const staffName = (staff: { firstName: string; lastName: string } | null) =>
  staff ? `${staff.lastName} ${staff.firstName}` : null;

/** All lessons of a class, shaped for display and sorted by day then time. */
export async function getClassLessons(
  classId: string,
  locale: string
): Promise<LessonView[]> {
  const lessons = await prisma.lesson.findMany({
    where: { classId },
    include: { subject: true, staff: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  return lessons.map((l) => ({
    id: l.id,
    dayOfWeek: l.dayOfWeek,
    startTime: l.startTime,
    endTime: l.endTime,
    subject: localizeSubject(l.subject, locale),
    teacher: staffName(l.staff),
    room: l.room,
  }));
}

export type LessonState = "past" | "now" | "next";

/**
 * The day whose lessons matter now: today until its last lesson ends, then the
 * next day with lessons, past any holiday. Null when the timetable is empty.
 */
export function nextLessonDay<T extends LessonView>(
  lessons: T[],
  now: Date,
  holidays: HolidayPeriod[] = []
) {
  // The school is in UTC+1 all year round; shifted this way, the UTC fields
  // read as local time.
  const local = new Date(now.getTime() + 60 * 60 * 1000);
  const time = local.toISOString().slice(11, 16);

  if (lessons.length === 0) return null;
  for (let inDays = 0; inDays <= 366; inDays++) {
    const date = new Date(local);
    date.setUTCDate(date.getUTCDate() + inDays);
    if (holidayOn(holidays, date.toISOString().slice(0, 10))) continue;
    const ofDay = lessons.filter((l) => l.dayOfWeek === date.getUTCDay());
    const over = inDays === 0 && ofDay.every((l) => l.endTime <= time);
    if (ofDay.length === 0 || over) continue;
    return {
      date,
      inDays,
      lessons: ofDay.map((l) => ({
        ...l,
        state: (inDays > 0 || time < l.startTime
          ? "next"
          : time < l.endTime
            ? "now"
            : "past") as LessonState,
      })),
    };
  }
  return null;
}

export type TeacherLesson = LessonView & { classId: string; className: string };

/** All lessons taught by a teacher, showing the class instead of the teacher. */
export async function getTeacherLessons(
  staffId: string,
  locale: string,
  { currentYearOnly = false }: { currentYearOnly?: boolean } = {}
): Promise<TeacherLesson[]> {
  const lessons = await prisma.lesson.findMany({
    where: {
      staffId,
      ...(currentYearOnly && { class: { schoolYear: { isCurrent: true } } }),
    },
    include: { subject: true, class: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  return lessons.map((l) => ({
    id: l.id,
    dayOfWeek: l.dayOfWeek,
    startTime: l.startTime,
    endTime: l.endTime,
    subject: localizeSubject(l.subject, locale),
    teacher: null,
    room: l.room,
    classId: l.classId,
    className: l.class.name,
  }));
}

export type ConflictKind = "class" | "teacher" | "room";

/**
 * Detects whether a new lesson would overlap an existing one for the same
 * class, the same teacher, or the same room on the same day. Times are
 * zero-padded "HH:MM" strings, so lexical comparison is chronological.
 */
export async function findLessonConflict(input: {
  classId: string;
  staffId?: string | null;
  room?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}): Promise<ConflictKind | null> {
  const sameDay = await prisma.lesson.findMany({
    where: {
      dayOfWeek: input.dayOfWeek,
      OR: [
        { classId: input.classId },
        ...(input.staffId ? [{ staffId: input.staffId }] : []),
        ...(input.room ? [{ room: input.room }] : []),
      ],
    },
    select: {
      classId: true,
      staffId: true,
      room: true,
      startTime: true,
      endTime: true,
    },
  });

  for (const l of sameDay) {
    const overlaps =
      input.startTime < l.endTime && l.startTime < input.endTime;
    if (!overlaps) continue;
    if (l.classId === input.classId) return "class";
    if (input.staffId && l.staffId === input.staffId) return "teacher";
    if (input.room && l.room === input.room) return "room";
  }
  return null;
}
