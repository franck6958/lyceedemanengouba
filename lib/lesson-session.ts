/**
 * Rules of the lesson book that need no database: what a session holds, where
 * it stands, and what the discipline office should look at.
 */

export const LESSON_KINDS = [
  "lesson",
  "exercises",
  "practical",
  "assessment",
  "correction",
  "remediation",
] as const;
export type LessonKind = (typeof LESSON_KINDS)[number];

export const LESSON_STEPS = [
  "discovery",
  "processing",
  "synthesis",
  "rule",
  "consolidation",
  "integration",
] as const;
export type LessonStep = (typeof LESSON_STEPS)[number];
export type LessonSteps = Partial<Record<LessonStep, string>>;

/** What can be corrected after the visa. */
export type SessionContent = {
  kind: LessonKind;
  title: string | null;
  lesson: string;
  steps: LessonSteps;
  context: string | null;
  expectedAction: string | null;
  resources: string | null;
  materials: string | null;
  homework: string | null;
  /** YYYY-MM-DD */
  dueDate: string | null;
  observations: string | null;
  remediation: string | null;
};
export type ContentField = keyof SessionContent;

export const CONTENT_FIELDS: ContentField[] = [
  "kind",
  "title",
  "lesson",
  "steps",
  "context",
  "expectedAction",
  "resources",
  "materials",
  "homework",
  "dueDate",
  "observations",
  "remediation",
];

const same = (field: ContentField, a: SessionContent, b: SessionContent) =>
  field === "steps"
    ? LESSON_STEPS.every((s) => (a.steps[s] ?? "") === (b.steps[s] ?? ""))
    : (a[field] ?? "") === (b[field] ?? "");

/** The fields a correction changes, before and after; null when none does. */
export function contentChanges(before: SessionContent, after: SessionContent) {
  const fields = CONTENT_FIELDS.filter((f) => !same(f, before, after));
  if (fields.length === 0) return null;
  const pick = (content: SessionContent) =>
    Object.fromEntries(
      fields.map((f) => [f, content[f]])
    ) as Partial<SessionContent>;
  return { before: pick(before), after: pick(after) };
}

export const minutesOf = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Hours a teacher has to sign a session after it ends. */
export const SIGN_DELAY_HOURS = 24;

/** The school is in UTC+1 all year round. */
const instant = (date: string, time: string) =>
  Date.parse(`${date}T${time}:00+01:00`);

export type SessionState =
  | "upcoming"
  | "toFill"
  | "draft"
  | "late"
  | "signed"
  | "visaed";

export function sessionState({
  status,
  date,
  startTime,
  endTime,
  now,
  since,
}: {
  /** Null when nothing is written yet. */
  status: "draft" | "signed" | "visaed" | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  now: Date;
  /** First day the lesson book is expected. */
  since: string;
}): SessionState {
  if (status === "signed" || status === "visaed") return status;
  const deadline =
    instant(date, endTime ?? "23:59") + SIGN_DELAY_HOURS * 3_600_000;
  if (date >= since && now.getTime() > deadline) return "late";
  if (status === "draft") return "draft";
  return now.getTime() < instant(date, startTime ?? "00:00")
    ? "upcoming"
    : "toFill";
}

/** A session is signed once it has started, never ahead. */
export const hasStarted = (date: string, startTime: string, now: Date) =>
  now.getTime() >= instant(date, startTime);

type Hours = { startTime: string; endTime: string };

/** The timetable lesson a session belongs to: same start, else overlapping. */
export function matchingLesson<L extends Hours>(
  session: Hours,
  lessons: L[]
): L | undefined {
  return (
    lessons.find((l) => l.startTime === session.startTime) ??
    lessons.find(
      (l) => l.startTime < session.endTime && session.startTime < l.endTime
    )
  );
}

export type SessionIssue =
  | { kind: "noHours" }
  | { kind: "offTimetable" }
  | { kind: "duration"; declared: number; planned: number };

/** Why a signed session should be read before its visa; null when it fits. */
export function sessionIssue(
  session: { startTime: string | null; endTime: string | null },
  lessons: Hours[]
): SessionIssue | null {
  const { startTime, endTime } = session;
  if (!startTime || !endTime) return { kind: "noHours" };
  const planned = matchingLesson({ startTime, endTime }, lessons);
  if (!planned) return { kind: "offTimetable" };
  const length = (h: Hours) => minutesOf(h.endTime) - minutesOf(h.startTime);
  const declared = length({ startTime, endTime });
  return declared === length(planned)
    ? null
    : { kind: "duration", declared, planned: length(planned) };
}
