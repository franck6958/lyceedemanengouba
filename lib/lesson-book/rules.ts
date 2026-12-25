import type {
  LessonKind,
  LessonStatus,
  UserRole,
} from "@/lib/generated/prisma/client";

/*
 * The rules of the lesson book, without database: who may do what, what counts
 * as late, and how the rates are worked out. Shared by server and browser.
 */

export const LESSON_KINDS: LessonKind[] = [
  "course",
  "tutorial",
  "practical",
  "assessment",
  "correction",
  "remediation",
];

/** Stages of a session, all optional. */
export const STEP_KINDS = [
  "discovery",
  "processing",
  "confrontation",
  "rule",
  "consolidation",
  "integration",
] as const;
export type StepKind = (typeof STEP_KINDS)[number];

/** What the screens show: those besides the status are worked out, never stored. */
export type SessionState = LessonStatus | "late" | "todo" | "next" | "absent";

// --- Rights ----------------------------------------------------------------

export type Actor = {
  id: string;
  role: UserRole;
  staffId: string | null;
  /** Subjects followed as "animateur pédagogique". */
  leads: string[];
};
export type NoteRef = {
  staffId: string | null;
  subjectId: string;
  status: LessonStatus;
};

/** Reads the signed sessions of the whole school. */
export const SCHOOL_READERS: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "inspecteur",
];
export const LESSON_BOOK_ROLES: UserRole[] = [...SCHOOL_READERS, "enseignant"];

export const readsSchool = (a: Actor) => SCHOOL_READERS.includes(a.role);
const isOwn = (a: Actor, n: { staffId: string | null }) =>
  !!a.staffId && a.staffId === n.staffId;
const isLead = (a: Actor, n: { subjectId: string }) =>
  a.role === "enseignant" && a.leads.includes(n.subjectId);

export const canWrite = (a: Actor, n: NoteRef) =>
  a.role === "enseignant" && isOwn(a, n) && n.status !== "visaed";
export const canDelete = (a: Actor, n: NoteRef) =>
  canWrite(a, n) && n.status === "draft";
export const canRead = (a: Actor, n: NoteRef) =>
  (a.role === "enseignant" && isOwn(a, n)) ||
  (n.status !== "draft" && (readsSchool(a) || isLead(a, n)));
/** Nobody visas their own session, even with two duties. */
export const canReview = (a: Actor, n: NoteRef) =>
  a.role === "censeur" && !isOwn(a, n) && n.status === "signed";
export const canComment = (a: Actor, n: NoteRef) =>
  isLead(a, n) && !isOwn(a, n) && n.status !== "draft";
export const canAskCorrection = (a: Actor, n: NoteRef) =>
  a.role === "enseignant" && isOwn(a, n) && n.status === "visaed";
export const canDecideCorrection = (a: Actor, n: NoteRef) =>
  a.role === "censeur" && !isOwn(a, n) && n.status === "visaed";
/** Teachers export their own book, the principal any. */
export const canExport = (a: Actor, staffId: string | null) =>
  a.role === "direction" || (a.role === "enseignant" && isOwn(a, { staffId }));
export const canManageSyllabus = (a: Actor, subjectId: string) =>
  ["super_admin", "direction", "censeur"].includes(a.role) ||
  isLead(a, { subjectId });
export const canManageSettings = (a: Actor) =>
  ["super_admin", "direction"].includes(a.role);

// --- Timetable ---------------------------------------------------------------

export type Slot = {
  classId: string;
  subjectId: string;
  staffId: string | null;
  /** 1 = Monday … 6 = Saturday */
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  /** YYYY-MM-DD, both included; null = no limit. */
  validFrom: string | null;
  validTo: string | null;
};
export type Occurrence = {
  classId: string;
  subjectId: string;
  staffId: string | null;
  date: string;
  startTime: string;
  endTime: string;
};

export const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};
export const duration = (start: string, end: string) =>
  Math.max(0, minutesOf(end) - minutesOf(start));

const DAY = 86_400_000;
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const mondayOf = (date: string) =>
  addDays(date, -((new Date(date).getUTCDay() + 6) % 7));

/** The instant a school time stands for; Cameroon is UTC+1 all year round. */
export const instant = (date: string, time: string) =>
  new Date(`${date}T${time}:00+01:00`);

/**
 * The sessions the timetable gives between two days. Periods that follow each
 * other for the same class, subject and teacher are one session.
 */
export function occurrences(
  slots: Slot[],
  from: string,
  to: string,
  holidays: { start: string; end: string }[]
): Occurrence[] {
  const byDay = new Map<number, Slot[]>();
  for (const s of slots) {
    byDay.set(s.dayOfWeek, [...(byDay.get(s.dayOfWeek) ?? []), s]);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }
  const all: Occurrence[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (holidays.some((h) => h.start <= date && date <= h.end)) continue;
    const ofDay: Occurrence[] = [];
    for (const s of byDay.get(new Date(date).getUTCDay()) ?? []) {
      if (s.validFrom && date < s.validFrom) continue;
      if (s.validTo && date > s.validTo) continue;
      const before = ofDay.find(
        (o) =>
          o.endTime === s.startTime &&
          o.classId === s.classId &&
          o.subjectId === s.subjectId &&
          o.staffId === s.staffId
      );
      if (before) before.endTime = s.endTime;
      else {
        ofDay.push({
          classId: s.classId,
          subjectId: s.subjectId,
          staffId: s.staffId,
          date,
          startTime: s.startTime,
          endTime: s.endTime,
        });
      }
    }
    all.push(...ofDay);
  }
  return all;
}

export type TimedNote = {
  classId: string;
  subjectId: string;
  staffId: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  status: LessonStatus;
};

/** Whether a note is about this lesson. One without times covers its day. */
export const covers = (n: TimedNote, o: Occurrence) =>
  n.date === o.date &&
  n.classId === o.classId &&
  n.subjectId === o.subjectId &&
  (!o.staffId || !n.staffId || n.staffId === o.staffId) &&
  (!n.startTime ||
    !n.endTime ||
    (n.startTime < o.endTime && o.startTime < n.endTime));

export const isLate = (o: Occurrence, now: Date, delayHours: number) =>
  now.getTime() > instant(o.date, o.endTime).getTime() + delayHours * 3_600_000;

/** What to show for a lesson of the timetable, with its note if any. */
export function stateOf(
  o: Occurrence,
  note: { status: LessonStatus } | null,
  now: Date,
  delayHours: number,
  /** The roll call says the teacher was not there. */
  teacherAbsent = false
): SessionState {
  if (note && note.status !== "draft") return note.status;
  if (teacherAbsent) return note ? "draft" : "absent";
  if (isLate(o, now, delayHours)) return "late";
  if (note) return "draft";
  return now < instant(o.date, o.startTime) ? "next" : "todo";
}

// --- Rates -------------------------------------------------------------------

/** Null when nothing was due: "—" on screen, never 0 %. */
export const rate = (done: number, due: number): number | null =>
  due > 0 ? done / due : null;

/** Minutes as hours, or as periods when the school counts them. */
export const hoursOf = (minutes: number, periodMinutes: number | null) =>
  Math.round((minutes / (periodMinutes ?? 60)) * 10) / 10;

export type RateNote = TimedNote & {
  completed: boolean;
  syllabusLessonId: string | null;
  enrolledCount: number | null;
  absentCount: number | null;
};
export type PlannedLesson = {
  id: string;
  isPractical: boolean;
  /** Null when neither the syllabus nor the class gives a date. */
  plannedOn: string | null;
};
export type Pair = { done: number; due: number; rate: number | null };
export type Rates = {
  /** Minutes. */
  hours: Pair;
  program: Pair;
  practicals: Pair;
  attendance: Pair;
  /** Lessons due by today and not finished. */
  behind: number;
};

const pair = (done: number, due: number): Pair => ({
  done,
  due,
  rate: rate(done, due),
});

/** Drafts never count: nothing is done until it is signed. */
export function computeRates(input: {
  occurrences: Occurrence[];
  notes: RateNote[];
  lessons: PlannedLesson[];
  now: Date;
  today: string;
}): Rates {
  const notes = input.notes.filter((n) => n.status !== "draft");
  const timed = notes.flatMap((n) =>
    n.startTime && n.endTime
      ? [{ ...n, minutes: duration(n.startTime, n.endTime) }]
      : []
  );
  const past = input.occurrences.filter(
    (o) => instant(o.date, o.endTime) <= input.now
  );
  const sum = <T>(list: T[], of: (item: T) => number) =>
    list.reduce((total, item) => total + of(item), 0);

  const finished = new Set(
    notes.flatMap((n) =>
      n.completed && n.syllabusLessonId ? [n.syllabusLessonId] : []
    )
  );
  const due = input.lessons.filter(
    (l) => l.plannedOn && l.plannedOn <= input.today
  );
  const practicals = input.lessons.filter((l) => l.isPractical);
  const courses = input.lessons.filter((l) => !l.isPractical);
  const isDone = (l: PlannedLesson) => finished.has(l.id);
  // One done ahead of time counts as due, so that the rate stays under 100 %.
  const practicalsDue = practicals.filter((l) => due.includes(l) || isDone(l));
  const called = timed.filter((n) => n.enrolledCount && n.absentCount !== null);

  return {
    hours: pair(
      sum(timed, (n) => n.minutes),
      sum(past, (o) => duration(o.startTime, o.endTime))
    ),
    program: pair(courses.filter(isDone).length, courses.length),
    practicals: pair(practicals.filter(isDone).length, practicalsDue.length),
    attendance: pair(
      sum(called, (n) => (n.enrolledCount! - n.absentCount!) * n.minutes),
      sum(called, (n) => n.enrolledCount! * n.minutes)
    ),
    behind: due.filter((l) => !isDone(l)).length,
  };
}
