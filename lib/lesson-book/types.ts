import type { LessonKind } from "@/lib/generated/prisma/client";
import type { SessionValues } from "@/lib/validation/lesson-book";
import type { Rates, SessionState } from "./rules";

/** One session on the day, week, late and visa lists. */
export type SessionRow = {
  key: string;
  noteId: string | null;
  version: number;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  staffId: string | null;
  teacher: string | null;
  date: string;
  startTime: string;
  endTime: string;
  state: SessionState;
  kind: LessonKind | null;
  /** The syllabus lesson: "7 · Thalès". */
  title: string | null;
  lesson: string;
  homework: string | null;
  dueDate: string | null;
  signedAt: string | null;
  /** Why the censeur sent it back. */
  returned: string | null;
  /** Written by the reader. */
  own: boolean;
};

export type LessonOption = {
  id: string;
  number: number;
  title: string;
  isPractical: boolean;
  module: string;
  situationFamily: string | null;
  context: string;
  expectedAction: string;
  resources: string;
};
export type FormOptions = {
  className: string;
  subject: string;
  sequences: { id: string; name: string }[];
  lessons: LessonOption[];
  /** Days this class has the subject next, for the homework. */
  nextDates: string[];
  entry: "life" | "work";
};

/** All a form needs; also kept on the device for the days without network. */
export type FormData = {
  key: string;
  noteId: string | null;
  version: number;
  status: "draft" | "signed" | "visaed" | null;
  values: SessionValues;
  options: FormOptions;
};
export type OfflinePlan = {
  userId: string;
  preparedAt: string;
  sessions: FormData[];
};

export type PlannedRow = {
  id: string;
  number: number;
  title: string;
  isPractical: boolean;
  plannedOn: string | null;
  /** The class has its own date. */
  moved: boolean;
  doneOn: string | null;
  late: boolean;
  /** Days between the planned date and the real one. */
  gap: number | null;
};
export type ProgressLine = {
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  teachers: string[];
  rates: Rates;
};
/** A teacher and the state of their book. */
export type TeacherBook = {
  id: string;
  name: string;
  /** "Mathématiques : 6ème, 5ème" */
  teaches: string[];
  signed: number;
  visaed: number;
  late: number;
  lastDate: string | null;
};
export type VisaFlag = "duration" | "offTimetable" | "skipped";
export type VisaRow = SessionRow & {
  flags: { kind: VisaFlag; detail: string }[];
  steps: SessionValues["steps"];
  enrolledCount: number | null;
  absentCount: number | null;
};
export type CorrectionRow = {
  id: string;
  noteId: string;
  label: string;
  teacher: string;
  date: string;
  reason: string;
  before: SessionValues;
  after: SessionValues;
};
export type Filters = {
  classId?: string;
  subjectId?: string;
  staffId?: string;
  /** Place of the sequence in the year, from 1. */
  sequence?: number;
};
