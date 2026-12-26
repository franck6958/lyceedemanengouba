/*
 * The rules of teachers' attendance. No database here, so that they can be
 * tested on their own.
 */
import type {
  ExcuseStatus,
  TeacherSessionStatus,
  UserRole,
} from "@/lib/generated/prisma/client";
import { addDays, instant, minutesOf } from "@/lib/lesson-book/rules";
import { fold } from "@/lib/fold";

/** Who follows the attendance of teachers, and may correct it. */
export const FOLLOWERS: UserRole[] = ["super_admin", "direction", "censeur"];
/** Who reads the explanations, answers them, and sees the reports. */
export const DECIDERS: UserRole[] = ["super_admin", "direction"];

export type SessionStatus = TeacherSessionStatus;

/** The lesson was not given, whatever the reason. */
export const ABSENT: SessionStatus[] = [
  "awaiting",
  "under_review",
  "justified",
  "unjustified",
];
export const isAbsent = (s: SessionStatus) => ABSENT.includes(s);

/** What a teacher can still explain. */
export const EXPLAINABLE: SessionStatus[] = [
  "to_confirm",
  "awaiting",
  "unjustified",
];

/** Why a check-in deserves a look. */
export const DOUBTS = [
  "no_position",
  "imprecise",
  "other_room",
  "new_device",
  "shared_device",
  "clock",
  "late_sync",
  "after_confirmation",
] as const;
export type Doubt = (typeof DOUBTS)[number];

export const REASONS = [
  "illness",
  "family",
  "bereavement",
  "official",
  "training",
  "transport",
  "other",
] as const;
export type Reason = (typeof REASONS)[number];

// --- The lessons of a day ----------------------------------------------------

export type PlannedLesson = {
  classId: string;
  subjectId: string;
  staffId: string;
  room: string | null;
  date: string;
  startTime: string;
  endTime: string;
};

export type Change = {
  classId: string;
  subjectId: string;
  staffId: string;
  date: string;
  startTime: string;
  newDate: string | null;
  newStartTime: string | null;
  newEndTime: string | null;
  newRoom: string | null;
};

export type Exam = {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  classId: string | null;
  sectionId: string | null;
};

export const lessonKey = (l: {
  staffId: string;
  classId: string;
  date: string;
  startTime: string;
}) => [l.staffId, l.classId, l.date, l.startTime].join("|");

const byTime = (a: PlannedLesson, b: PlannedLesson) =>
  a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);

/** Takes cancelled lessons away and puts moved ones where they now are. */
export function applyChanges(
  lessons: PlannedLesson[],
  changes: Change[],
  from: string,
  to: string
): PlannedLesson[] {
  const kept = lessons.filter(
    (l) =>
      !changes.some(
        (c) =>
          c.classId === l.classId &&
          c.staffId === l.staffId &&
          c.date === l.date &&
          c.startTime === l.startTime
      )
  );
  const moved = changes.flatMap((c) =>
    c.newDate && c.newStartTime && c.newEndTime && from <= c.newDate && c.newDate <= to
      ? [
          {
            classId: c.classId,
            subjectId: c.subjectId,
            staffId: c.staffId,
            room: c.newRoom,
            date: c.newDate,
            startTime: c.newStartTime,
            endTime: c.newEndTime,
          },
        ]
      : []
  );
  return [...kept, ...moved].sort(byTime);
}

/** Tried with a few teachers first; an empty list means everybody. */
export const follows = (settings: { followedIds: string[] }, staffId: string) =>
  settings.followedIds.length === 0 || settings.followedIds.includes(staffId);

/** During its exams, a class does not have its usual lessons. */
export const duringExam = (
  l: PlannedLesson,
  sectionId: string,
  exams: Exam[]
) =>
  exams.some(
    (e) =>
      e.startDate <= l.date &&
      l.date <= e.endDate &&
      (e.classId
        ? e.classId === l.classId
        : !e.sectionId || e.sectionId === sectionId) &&
      (!e.startTime ||
        !e.endTime ||
        (e.startTime < l.endTime && l.startTime < e.endTime))
  );

// --- Checking in -------------------------------------------------------------

const MINUTE = 60_000;

/** Two names typed differently are the same room: "Salle 12", "salle  12 ". */
export const sameRoom = (a: string, b: string) => {
  const plain = (s: string) => fold(s).replace(/\s+/g, " ").trim();
  return plain(a) === plain(b);
};

/**
 * The lesson a teacher checks in for. Between two lessons it is the next one;
 * when one of them is in this very room, it is that one.
 */
export function lessonToCheckIn<
  L extends PlannedLesson,
>(
  lessons: L[],
  {
    at,
    earlyMinutes,
    room,
    isDone,
  }: {
    at: Date;
    earlyMinutes: number;
    room: string | null;
    isDone: (lesson: L) => boolean;
  }
): { lesson: L; done: boolean } | null {
  const open = lessons.filter(
    (l) =>
      at.getTime() >=
        instant(l.date, l.startTime).getTime() - earlyMinutes * MINUTE &&
      at < instant(l.date, l.endTime)
  );
  const left = open.filter((l) => !isDone(l));
  const pick = (list: L[]) =>
    (room !== null && list.find((l) => l.room && sameRoom(l.room, room))) ||
    [...list].sort(byTime).at(-1);
  const lesson = pick(left);
  if (lesson) return { lesson, done: false };
  const already = pick(open);
  return already ? { lesson: already, done: true } : null;
}

/** On time, or late and by how much. */
export function arrival(
  lesson: { date: string; startTime: string },
  at: Date,
  lateMinutes: number
): { status: "present" | "late"; lateMinutes: number | null } {
  const late = Math.floor(
    (at.getTime() - instant(lesson.date, lesson.startTime).getTime()) / MINUTE
  );
  return late > lateMinutes
    ? { status: "late", lateMinutes: late }
    : { status: "present", lateMinutes: null };
}

/** "180 m", "2,4 km" */
export const metresText = (metres: number, locale: string) =>
  metres < 1000
    ? `${Math.round(metres)} m`
    : `${(metres / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;

export type Point = { latitude: number; longitude: number };

/** Metres between two places. */
export function distanceBetween(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** Beyond this, the device does not really know where it is. */
const VAGUE = 300;

/**
 * far: certainly not at the school, even with the margin the device gives.
 * unknown: nothing to compare with, as the school's place is not set.
 */
export function placeOf(
  school: (Point & { radius: number }) | null,
  position: (Point & { accuracy: number }) | null
): {
  verdict: "unknown" | "no_position" | "imprecise" | "far" | "here";
  distance: number | null;
} {
  if (!school) return { verdict: "unknown", distance: null };
  if (!position) return { verdict: "no_position", distance: null };
  const distance = distanceBetween(school, position);
  if (distance - position.accuracy > school.radius) {
    return { verdict: "far", distance };
  }
  return {
    verdict: position.accuracy > VAGUE ? "imprecise" : "here",
    distance,
  };
}

/** A device whose clock is off by more than this is worth a look. */
const CLOCK_MARGIN = 5 * MINUTE;
/** Sent this long after the scan, it had been kept without network. */
const OFFLINE_AFTER = MINUTE;
/** Older scans are no longer taken. */
export const MAX_SCAN_AGE = 3 * 86_400_000;

/**
 * When a code was really scanned. The device says when it scanned and when it
 * sends, on its own clock: the difference is right even if the clock is not.
 */
export function scanTime(scannedAt: Date, sentAt: Date, now: Date) {
  const waited = Math.max(0, sentAt.getTime() - scannedAt.getTime());
  return {
    at: new Date(now.getTime() - waited),
    offline: waited > OFFLINE_AFTER,
    wrongClock: Math.abs(now.getTime() - sentAt.getTime()) > CLOCK_MARGIN,
    tooOld: waited > MAX_SCAN_AGE,
  };
}

// --- Absences ----------------------------------------------------------------

export const alertDue = (
  l: { date: string; startTime: string },
  alertMinutes: number,
  now: Date
) => now.getTime() >= instant(l.date, l.startTime).getTime() + alertMinutes * MINUTE;

/** Where an absence stands, given what the teacher had announced for it. */
export const absenceStatus = (
  announced: { status: ExcuseStatus } | null | undefined
): SessionStatus =>
  announced?.status === "accepted"
    ? "justified"
    : announced?.status === "pending"
      ? "under_review"
      : "awaiting";

/** The period announced contains the start of the lesson. */
export const announcedFor = (
  e: { startsAt: Date | null; endsAt: Date | null },
  l: { date: string; startTime: string }
) => {
  const start = instant(l.date, l.startTime);
  return !!e.startsAt && !!e.endsAt && e.startsAt <= start && start < e.endsAt;
};

/** The day at the school, UTC+1 all year round. */
const dayAt = (ms: number) => new Date(ms + 3_600_000).toISOString().slice(0, 10);

/**
 * A number of hours later, not counting closed days: an absence on Friday is
 * not to be explained during the weekend.
 */
export function addOpenHours(
  from: Date,
  hours: number,
  isClosed: (day: string) => boolean
): Date {
  let at = from.getTime();
  let left = hours * 3_600_000;
  // A year of closed days would be a mistake in the holidays: stop there.
  for (let guard = 0; guard < 400; guard++) {
    const day = dayAt(at);
    const midnight = instant(addDays(day, 1), "00:00").getTime();
    if (isClosed(day)) {
      at = midnight;
      continue;
    }
    // At midnight sharp, the deadline is still the evening before.
    if (at + left <= midnight) return new Date(at + left);
    left -= midnight - at;
    at = midnight;
  }
  return new Date(at + left);
}

/** Saturday, Sunday and the holidays of the school. */
export const closedDays =
  (holidays: { start: string; end: string }[]) => (day: string) =>
    [0, 6].includes(new Date(day).getUTCDay()) ||
    holidays.some((h) => h.start <= day && day <= h.end);

// --- Report ------------------------------------------------------------------

export type Totals = {
  /** Lessons over, or missed. */
  planned: number;
  present: number;
  late: number;
  lateMinutes: number;
  justified: number;
  unjustified: number;
  /** Absences not settled yet. */
  open: number;
  missedMinutes: number;
  /** Lessons over that nobody has any trace of. */
  unknown: number;
  /** Lessons given out of those known; null when there is none. */
  rate: number | null;
};

export function totalsOf(
  planned: PlannedLesson[],
  sessions: {
    staffId: string;
    classId: string;
    date: string;
    startTime: string;
    endTime: string;
    status: SessionStatus;
    lateMinutes: number | null;
  }[],
  now: Date
): Totals {
  const known = sessions.filter((s) => s.status !== "cancelled");
  const keys = new Set(sessions.map(lessonKey));
  const unknown = planned.filter(
    (l) => instant(l.date, l.endTime) <= now && !keys.has(lessonKey(l))
  ).length;
  const count = (...list: SessionStatus[]) =>
    known.filter((s) => list.includes(s.status)).length;
  const missed = known.filter((s) => isAbsent(s.status));
  const given = count("present", "late");
  return {
    planned: known.length + unknown,
    present: count("present"),
    late: count("late"),
    lateMinutes: known.reduce(
      (sum, s) => sum + (s.status === "late" ? (s.lateMinutes ?? 0) : 0),
      0
    ),
    justified: count("justified"),
    unjustified: count("unjustified"),
    open: count("to_confirm", "awaiting", "under_review"),
    missedMinutes: missed.reduce(
      (sum, s) => sum + minutesOf(s.endTime) - minutesOf(s.startTime),
      0
    ),
    unknown,
    rate: given + missed.length > 0 ? given / (given + missed.length) : null,
  };
}
