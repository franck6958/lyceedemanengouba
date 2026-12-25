/**
 * How the roll calls of the lessons make up a day. Kept free of the database so
 * that the rules can be tested.
 */

export type TimetableLesson = {
  startTime: string;
  endTime: string;
  subjectId: string;
  staffId: string | null;
};

/**
 * Lessons of a day with one roll call each: periods that follow each other
 * with the same subject and teacher are a single lesson.
 */
export function mergeLessons<L extends TimetableLesson>(lessons: L[]): L[] {
  const merged: L[] = [];
  for (const lesson of [...lessons].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )) {
    const last = merged.at(-1);
    if (
      last &&
      last.endTime === lesson.startTime &&
      last.subjectId === lesson.subjectId &&
      last.staffId === lesson.staffId
    ) {
      merged[merged.length - 1] = { ...last, endTime: lesson.endTime };
    } else {
      merged.push(lesson);
    }
  }
  return merged;
}

export type LessonStatus = {
  startTime: string;
  present: boolean;
  late: boolean;
  justified: boolean;
  justification: string | null;
};

export type DayStatus = Omit<LessonStatus, "startTime">;

/**
 * The day of a student: absent when missing from every lesson called so far,
 * late when they missed the first one or came late to any.
 */
export function summarizeDay(lessons: LessonStatus[]): DayStatus {
  const inOrder = [...lessons].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  if (inOrder.length > 0 && inOrder.every((l) => !l.present)) {
    return {
      present: false,
      late: false,
      justified: inOrder.every((l) => l.justified),
      justification: inOrder.find((l) => l.justification)?.justification ?? null,
    };
  }
  return {
    present: true,
    late: inOrder.some((l, i) => l.late || (i === 0 && !l.present)),
    justified: false,
    justification: null,
  };
}

type Status = Pick<LessonStatus, "present" | "late" | "justified">;

/**
 * Whether the parents hear about a student's status in a lesson. Not at every
 * lesson: only when it differs from the lesson before, or corrects what was
 * said for this one.
 */
export function shouldTellParents(
  now: Status,
  {
    saved,
    before,
    isToday,
  }: {
    /** What was recorded for this same lesson. */
    saved: Status | null;
    /** The lesson called before this one, the same day. */
    before: Status | null;
    isToday: boolean;
  }
): boolean {
  if (saved) {
    return (
      saved.present !== now.present ||
      saved.late !== now.late ||
      (!now.present && saved.justified !== now.justified)
    );
  }
  if (!now.present) return !before || before.present;
  if (now.late) return true;
  return isToday && (!before || !before.present);
}

/** Minutes before its start when a lesson is worth opening. */
const SOON = 10;

const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/**
 * The lesson to open first: the one asked for, else the one going on, else the
 * oldest without a roll call among those started or about to. A teacher's own
 * lessons come first.
 */
export function pickLesson<
  L extends {
    startTime: string;
    endTime: string;
    teacher: { id: string } | null;
    call: object | null;
  },
>(
  lessons: L[],
  {
    at,
    now,
    staffId,
  }: {
    at?: string;
    /** At the school; null for another day than today. */
    now: string | null;
    staffId: string | null;
  }
): L | undefined {
  // Either period of a double lesson leads to it.
  const asked =
    at && lessons.find((l) => l.startTime <= at && at < l.endTime);
  if (asked) return asked;
  const own = lessons.filter((l) => staffId && l.teacher?.id === staffId);
  const pool = own.length > 0 ? own : lessons;
  const started = pool.filter(
    (l) => now === null || minutes(l.startTime) <= minutes(now) + SOON
  );
  return (
    (now !== null &&
      started.find((l) => l.startTime <= now && now < l.endTime)) ||
    started.find((l) => !l.call) ||
    started.at(-1) ||
    pool[0]
  );
}

/** Where a class stands with the roll calls of a day. */
export function rollCallProgress({
  lessons,
  calls,
  recorded,
  now,
}: {
  lessons: TimetableLesson[];
  /** Start of the lessons already called. */
  calls: string[];
  /** The day has attendance, from its lessons or from a single roll call. */
  recorded: boolean;
  /** At the school; null for another day than today. */
  now: string | null;
}) {
  if (calls.length === 0 && (recorded || lessons.length === 0)) {
    return {
      done: recorded,
      taken: recorded ? 1 : 0,
      planned: 1,
      next: null as string | null,
    };
  }
  const starts = new Set([
    ...calls,
    ...mergeLessons(lessons).map((l) => l.startTime),
  ]);
  const waiting = [...starts].filter((s) => !calls.includes(s)).sort();
  return {
    /** Nothing started is left without a roll call. */
    done:
      calls.length > 0 && !waiting.some((start) => now === null || start <= now),
    taken: calls.length,
    planned: starts.size,
    /** Start of the first lesson still to be called. */
    next: waiting[0] ?? null,
  };
}
