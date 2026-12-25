import "server-only";
import { mergeLessons } from "@/lib/day-attendance";
import { prisma } from "@/lib/prisma";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Classes whose roll call this account may take. Teachers are limited to the
 * classes they are assigned to, which is also what links them to parents:
 * assignment → class → active enrolments → guardians. Nothing is stored, so
 * the link follows every change of assignment, enrolment or guardian.
 */
export function rollCallClassFilter(
  profile: SessionProfile
): Prisma.ClassWhereInput {
  return {
    establishmentId: profile.establishmentId,
    ...(profile.role === "enseignant"
      ? { staffAssignments: { some: { staffId: profile.staffId ?? "" } } }
      : {}),
  };
}

export function findRollCallClass(profile: SessionProfile, classId: string) {
  return prisma.class.findFirst({
    where: { ...rollCallClassFilter(profile), id: classId },
  });
}

/** Today's date (YYYY-MM-DD) at the school. */
export function schoolToday(): string {
  return schoolDay(new Date());
}

/** Calendar day at the school, as "2026-12-24". */
export function schoolDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
  }).format(date);
}

const SCHOOL_TIME = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Africa/Douala",
  hour: "2-digit",
  minute: "2-digit",
});

/** "08:15", at the school. */
export function schoolTime(date: Date): string {
  return SCHOOL_TIME.format(date);
}

/**
 * Subjects a teacher has in a class, and the one to propose for the roll call:
 * the only one, or the one on the timetable right now. Empty for other staff,
 * who take it in the name of their position.
 */
export async function getRollCallSubjects(
  profile: SessionProfile,
  classId: string,
  date: string
) {
  if (profile.role !== "enseignant" || !profile.staffId) {
    return { subjects: [], proposedId: null };
  }
  const { staffId } = profile;
  const assignments = await prisma.staffAssignment.findMany({
    where: { classId, staffId },
    select: { subject: { select: { id: true, nameFr: true, nameEn: true } } },
    orderBy: { subject: { nameFr: "asc" } },
  });
  const subjects = assignments.map((a) => a.subject);
  if (subjects.length <= 1 || date !== schoolToday()) {
    return { subjects, proposedId: subjects.length === 1 ? subjects[0].id : null };
  }
  const now = schoolTime(new Date());
  const lesson = await prisma.lesson.findFirst({
    where: {
      classId,
      staffId,
      subjectId: { in: subjects.map((s) => s.id) },
      dayOfWeek: new Date(date).getUTCDay(),
      startTime: { lte: now },
      endTime: { gt: now },
    },
    select: { subjectId: true },
  });
  return { subjects, proposedId: lesson?.subjectId ?? null };
}

const person = { select: { id: true, firstName: true, lastName: true } } as const;
const subjectNames = {
  select: { id: true, nameFr: true, nameEn: true },
} as const;

/**
 * Lessons of a class on a day, one per roll call to take: those of the
 * timetable, and those already called that have left it since.
 *
 * `wholeDay` is true when the day has a single roll call instead: nothing on
 * the timetable, or a day called before lessons had their own.
 */
export async function getDayLessons(classId: string, date: string) {
  const day = new Date(date);
  const [timetable, calls, records] = await Promise.all([
    prisma.lesson.findMany({
      where: { classId, dayOfWeek: day.getUTCDay() },
      select: {
        startTime: true,
        endTime: true,
        subjectId: true,
        staffId: true,
        subject: subjectNames,
        staff: person,
      },
    }),
    prisma.lessonRollCall.findMany({
      where: { classId, date: day },
      include: {
        subject: subjectNames,
        teacher: person,
        entries: true,
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.attendanceRecord.count({ where: { classId, date: day } }),
  ]);
  const callAt = new Map(calls.map((c) => [c.startTime, c]));
  const planned = mergeLessons(timetable);
  const lessons = [
    ...planned.map((l) => {
      const call = callAt.get(l.startTime) ?? null;
      return {
        startTime: l.startTime,
        endTime: call?.endTime ?? l.endTime,
        subject: call ? call.subject : l.subject,
        teacher: call ? call.teacher : l.staff,
        call,
      };
    }),
    ...calls
      .filter((c) => !planned.some((l) => l.startTime === c.startTime))
      .map((call) => ({
        startTime: call.startTime,
        endTime: call.endTime,
        subject: call.subject,
        teacher: call.teacher,
        call,
      })),
  ].sort((a, b) => a.startTime.localeCompare(b.startTime));
  return {
    lessons,
    wholeDay: calls.length === 0 && (lessons.length === 0 || records > 0),
  };
}

export type DayLesson = Awaited<
  ReturnType<typeof getDayLessons>
>["lessons"][number];
