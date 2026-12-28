import "server-only";
import {
  getDayLessons,
  rollCallClassFilter,
  schoolDay,
  schoolTime,
  schoolToday,
} from "@/lib/attendance";
import { firstLesson, isLate } from "@/lib/gate";
import { getLessonForms } from "@/lib/lesson-book/queries";
import { addDays } from "@/lib/lesson-book/rules";
import { localName } from "@/lib/names";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import {
  getPlannedLessons,
  getSettings,
  type Lesson,
} from "@/lib/teacher-attendance/planned";
import { follows } from "@/lib/teacher-attendance/rules";
import type { ClassLesson, ClassPlan, Presence, RollEntry } from "./class-rules";
import { courseFinder, getCourses, getNextLessons } from "./queries";
import type { Teacher } from "./service";
import type { CourseCard } from "./types";

/** Far enough to find the next school day after most holidays. */
const AHEAD = 21;

/** What a teacher's device keeps: the lessons of today and of the next school
 *  day, with their pupils, their course and their lesson book. */
export async function getClassPlan(
  profile: Teacher,
  locale: string
): Promise<ClassPlan> {
  const today = schoolToday();
  const [planned, courses, settings] = await Promise.all([
    getPlannedLessons(profile.establishmentId, today, addDays(today, AHEAD), {
      staffId: profile.staffId,
    }),
    getCourses(profile.staffId, locale),
    getSettings(profile.establishmentId),
  ]);
  const following = planned.find((l) => l.date > today)?.date;
  const [lessons, next] = await Promise.all([
    build(
      profile,
      locale,
      planned.filter((l) => l.date === today || l.date === following),
      courses
    ),
    getNextLessons(profile, locale, courses),
  ]);
  return {
    userId: profile.id,
    preparedAt: new Date().toISOString(),
    earlyMinutes: settings.earlyMinutes,
    lessons,
    wanted: [
      ...new Set(
        [...lessons, ...(next?.lessons ?? [])].flatMap((l) =>
          l.course ? [l.course.id] : []
        )
      ),
    ],
    courses: courses.map(({ id, version, lastPage, classes }) => ({
      id,
      version,
      lastPage,
      classes,
    })),
  };
}

/** One lesson to give, or null when the timetable has none then. */
export async function getClassLesson(
  profile: Teacher,
  locale: string,
  { classId, date, start }: { classId: string; date: string; start: string }
): Promise<ClassLesson | null> {
  const [planned, courses] = await Promise.all([
    getPlannedLessons(profile.establishmentId, date, date, {
      staffId: profile.staffId,
      classId,
    }),
    getCourses(profile.staffId, locale),
  ]);
  // Either period of a double lesson leads to it.
  const lesson = planned.find((l) => l.startTime <= start && start < l.endTime);
  return lesson
    ? (await build(profile, locale, [lesson], courses))[0]
    : null;
}

async function build(
  profile: Teacher,
  locale: string,
  lessons: Lesson[],
  courses: CourseCard[]
): Promise<ClassLesson[]> {
  if (lessons.length === 0) return [];
  const { staffId, establishmentId } = profile;
  const dates = [...new Set(lessons.map((l) => l.date))].sort();
  const [settings, courseOf, assigned, sessions] = await Promise.all([
    getSettings(establishmentId),
    courseFinder(staffId, dates.at(-1)!, courses),
    // Names of pupils only leave for the teachers of the class.
    prisma.staffAssignment.findMany({
      where: { staffId, class: rollCallClassFilter(profile) },
      select: { classId: true, subjectId: true },
    }),
    prisma.teacherSession.findMany({
      where: {
        staffId,
        date: { in: dates.map((d) => new Date(d)) },
        status: { in: ["present", "late"] },
      },
      select: {
        classId: true,
        date: true,
        startTime: true,
        status: true,
        lateMinutes: true,
        checkIns: {
          where: { accepted: true },
          select: { at: true },
          orderBy: { at: "asc" },
          take: 1,
        },
      },
    }),
  ]);
  const teaches = (l: Lesson, subject = false) =>
    assigned.some(
      (a) => a.classId === l.classId && (!subject || a.subjectId === l.subjectId)
    );
  const ours = lessons.filter((l) => teaches(l, true));
  const [forms, rolls] = await Promise.all([
    getLessonForms(profile, locale, ours),
    Promise.all(lessons.map((l) => (teaches(l) ? rollOf(l) : null))),
  ]);
  const checkIn = settings.mode !== "off" && follows(settings, staffId);

  return lessons.map((l, i): ClassLesson => {
    const session = sessions.find(
      (s) =>
        s.classId === l.classId &&
        schoolDay(s.date) === l.date &&
        s.startTime === l.startTime
    );
    const presence: Presence | null = session
      ? {
          status: session.status === "late" ? "late" : "present",
          time: session.checkIns[0] && schoolTime(session.checkIns[0].at),
          lateMinutes: session.lateMinutes,
        }
      : null;
    return {
      key: `${l.classId}:${l.subjectId}:${l.date}:${l.startTime}`,
      classId: l.classId,
      className: l.className,
      subjectId: l.subjectId,
      subject: localName(l.subject, locale),
      room: l.room,
      date: l.date,
      startTime: l.startTime,
      endTime: l.endTime,
      course: courseOf(l),
      roll: rolls[i],
      form: forms[ours.indexOf(l)] ?? null,
      presence,
      checkIn,
    };
  });
}

/** The roll call of a lesson: as it was taken or, before that, as the lesson
 *  before and the gate let it be guessed. */
async function rollOf(l: Lesson): Promise<ClassLesson["roll"]> {
  const date = new Date(l.date);
  const day = { classId: l.classId, date };
  const [enrollments, absences, records, arrivals, start, { lessons, wholeDay }] =
    await Promise.all([
      prisma.enrollment.findMany({
        where: { classId: l.classId, ...IN_CLASS },
        select: {
          student: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: [
          { student: { lastName: "asc" } },
          { student: { firstName: "asc" } },
        ],
      }),
      prisma.absence.findMany({ where: day }),
      prisma.attendanceRecord.findMany({ where: day }),
      prisma.gateArrival.findMany({
        where: {
          date,
          student: { enrollments: { some: { classId: l.classId, ...IN_CLASS } } },
        },
        select: { studentId: true, arrivedAt: true },
      }),
      firstLesson(l.classId, l.date),
      getDayLessons(l.classId, l.date),
    ]);
  const lesson = wholeDay
    ? undefined
    : lessons.find((x) => x.startTime <= l.startTime && l.startTime < x.endTime);
  const before = lesson
    ? lessons.findLast((x) => x.call && x.startTime < lesson.startTime)?.call
    : undefined;
  const passed = new Map(
    arrivals.map((a) => [a.studentId, schoolTime(a.arrivedAt)])
  );

  return {
    called: lesson ? !!lesson.call : wholeDay && records.length > 0,
    pupils: enrollments.map(({ student: s }): RollEntry => {
      const absence = absences.find((a) => a.studentId === s.id);
      const saved = lesson?.call?.entries.find((e) => e.studentId === s.id);
      const missedBefore =
        before?.entries.some((e) => e.studentId === s.id && !e.present) ?? false;
      const record = lesson ? undefined : records.find((r) => r.studentId === s.id);
      const absent = saved
        ? !saved.present
        : lesson
          ? missedBefore
          : !!absence;
      const gate = passed.get(s.id);
      return {
        id: s.id,
        name: `${s.lastName} ${s.firstName}`,
        absent,
        late:
          !absent &&
          (saved?.late ??
            record?.late ??
            (gate !== undefined && isLate(gate, lesson?.startTime ?? start))),
        justified: saved?.justified ?? absence?.justified ?? false,
        justification: saved?.justification ?? absence?.justification ?? "",
        missedBefore,
      };
    }),
  };
}
