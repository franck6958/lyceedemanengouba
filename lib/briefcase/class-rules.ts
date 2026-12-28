import { instant } from "@/lib/lesson-book/rules";
import type { FormData, LessonOption } from "@/lib/lesson-book/types";
import type { SessionValues } from "@/lib/validation/lesson-book";

/*
 * What the class mode works out by itself. Kept free of the database and of the
 * browser: the same rules serve with and without network.
 */

/** One pupil on the roll call. */
export type RollEntry = {
  id: string;
  name: string;
  absent: boolean;
  late: boolean;
  /** Set by the discipline office or the parents; the class mode keeps them. */
  justified: boolean;
  justification: string;
  /** Absent from the lesson called before this one. */
  missedBefore: boolean;
};

export type Presence = {
  status: "present" | "late" | "already" | "kept" | "refused";
  /** "09:21" */
  time?: string;
  lateMinutes?: number | null;
  doubtful?: boolean;
  /** Why the scan was refused, as the check-in screen names it. */
  reason?: string;
};

/** All the class mode needs for one lesson; also kept on the device. */
export type ClassLesson = {
  key: string;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  room: string | null;
  date: string;
  startTime: string;
  endTime: string;
  course: {
    id: string;
    title: string;
    /** 0 for a Word or PowerPoint file. */
    pages: number;
    page: number;
    syllabusLessonId: string | null;
  } | null;
  /** Null when the class is not one of the teacher's. */
  roll: { called: boolean; pupils: RollEntry[] } | null;
  /** The lesson book, ready to be filled in. Null for the same reason. */
  form: FormData | null;
  presence: Presence | null;
  /** The school asks this teacher to check in. */
  checkIn: boolean;
};

export type ClassPlan = {
  userId: string;
  preparedAt: string;
  /** How long before its start a lesson opens. */
  earlyMinutes: number;
  lessons: ClassLesson[];
  /** Courses to have on the device. */
  wanted: string[];
  /** What tells whether the kept copies are up to date. */
  courses: {
    id: string;
    version: string;
    lastPage: number;
    classes: { id: string; name: string; lastPage: number }[];
  }[];
};

type Timed = { date: string; startTime: string; endTime: string };

/** The lesson under way or about to start; the later one between two. */
export const lessonAt = <L extends Timed>(
  lessons: L[],
  now: Date,
  earlyMinutes: number
): L | null =>
  lessons
    .filter(
      (l) =>
        now.getTime() >=
          instant(l.date, l.startTime).getTime() - earlyMinutes * 60_000 &&
        now < instant(l.date, l.endTime)
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .at(-1) ?? null;

/** Minutes left, or before the start; null once it is over. */
export function timeLeft(l: Timed, now: Date) {
  const minutes = (time: string) =>
    Math.ceil((instant(l.date, time).getTime() - now.getTime()) / 60_000);
  const start = minutes(l.startTime);
  if (start > 0) return { until: "start" as const, minutes: start };
  const end = minutes(l.endTime);
  return end > 0 ? { until: "end" as const, minutes: end } : null;
}

export const countRoll = (pupils: RollEntry[]) => ({
  enrolled: pupils.length,
  absent: pupils.filter((p) => p.absent).length,
  late: pupils.filter((p) => p.late && !p.absent).length,
});

/** Where to start next time, given the last page read. */
export const nextTime = (read: number, pages: number) => ({
  page: Math.min(read + 1, Math.max(1, pages)),
  finished: read >= pages,
});

/**
 * The lesson book as the lesson leaves it. What the teacher wrote is never
 * replaced: only an empty field, or a text written here before, is.
 */
export function fillSession(
  base: SessionValues,
  {
    done,
    before,
    roll,
    lesson,
  }: {
    /** What was done, in words. */
    done: string;
    /** The words written here the time before. */
    before: string | undefined;
    roll: { enrolled: number; absent: number } | null;
    /** The lesson of the programme the course is about. */
    lesson: LessonOption | null;
  }
): SessionValues {
  const values = { ...base };
  if (!base.lesson.trim() || base.lesson === before) values.lesson = done;
  if (roll) {
    values.enrolledCount = roll.enrolled;
    values.absentCount = roll.absent;
  }
  return lesson ? chooseLesson(values, null, lesson) : values;
}

/** Takes another lesson of the programme. Texts that came from the one before
 *  follow; one's own stay. */
export function chooseLesson(
  values: SessionValues,
  from: LessonOption | null,
  to: LessonOption | null
): SessionValues {
  if (values.syllabusLessonId === (to?.id ?? null)) return values;
  const follow = (key: "context" | "expectedAction" | "resources") =>
    !values[key] || !from || values[key] === from[key]
      ? (to?.[key] ?? "")
      : values[key];
  return {
    ...values,
    syllabusLessonId: to?.id ?? null,
    completed: false,
    kind: to?.isPractical ? "practical" : values.kind,
    context: follow("context"),
    expectedAction: follow("expectedAction"),
    resources: follow("resources"),
  };
}

/** Address of the class mode, with or without network. */
export const classHref = (l: { classId: string; date: string; startTime: string }) =>
  `/briefcase/class?${new URLSearchParams({
    class: l.classId,
    date: l.date,
    start: l.startTime,
  })}`;
