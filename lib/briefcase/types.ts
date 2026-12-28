import type { CourseKind, ExamPart } from "@/lib/generated/prisma/client";
import type { ExamValues, SendingValues } from "@/lib/validation/briefcase";

export type { CourseKind };

export type CourseCard = {
  id: string;
  title: string;
  kind: CourseKind;
  shared: boolean;
  size: number;
  /** 0 for a Word or PowerPoint file. */
  pages: number;
  lastPage: number;
  subjectId: string | null;
  subject: string | null;
  /** Changes with the content. */
  version: string;
  past: boolean;
  /** The lesson of the programme it is about. */
  syllabusLessonId: string | null;
  classes: { id: string; name: string; lastPage: number; finished?: boolean | null }[];
};

export type NextLesson = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string | null;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  course: { id: string; title: string; pages: number; page: number } | null;
};

export type FilingOptions = {
  subjects: {
    id: string;
    name: string;
    classes: { id: string; name: string; level: string }[];
    lessons: { id: string; title: string; level: string }[];
  }[];
  usedBytes: number;
};

export type ReadingCourse = {
  id: string;
  title: string;
  kind: CourseKind;
  version: string;
  subject: string | null;
  teacher: string;
  note: string | null;
  lastPage: number;
  classes: { id: string; name: string; lastPage: number }[];
  fileName: string | null;
  size: number;
  pages: { src: string; width: number; height: number }[];
};

export type SharedCourse = {
  id: string;
  title: string;
  kind: CourseKind;
  pages: number;
  subject: string | null;
  teacher: string;
};

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------

export type { ExamPart };
export const EXAM_PARTS = ["paper", "correction", "marking"] as const;

type PageRef = { src: string; width: number; height: number };
export type ExamPages = Record<ExamPart, (PageRef & { id: string })[]>;

export type ExamCard = {
  id: string;
  title: string;
  subject: string;
  className: string;
  heldOn: string;
  /** Hidden until its day; then the teacher sends it. */
  state: "coming" | "to_send" | "sent";
  /** Pages of each part. */
  parts: Record<ExamPart, number>;
  /** Its grades are entered in the app. */
  graded: boolean;
  grades: number;
  /** Pupils whose parents have an account, and how many opened it. */
  families: number;
  read: number;
};

export type ExamOptions = {
  classId: string;
  subjectId: string;
  className: string;
  subject: string;
  sequences: { id: string; name: string }[];
}[];

export type ExamDetail = ExamCard & {
  values: ExamValues;
  pages: ExamPages;
  sending: SendingValues;
  average: number | null;
  pupils: number;
  /** Pupils of the class whose parents have an account. */
  reachable: number;
  readers: { id: string; name: string; readAt: string | null; account: boolean }[];
};

export type FamilyExamCard = {
  id: string;
  title: string;
  subject: string;
  heldOn: string;
  read: boolean;
};

export type FamilyExam = {
  id: string;
  title: string;
  subject: string;
  heldOn: string;
  teacher: { name: string; userId: string | null };
  advice: string | null;
  paper: PageRef[];
  /** The marking scheme comes last. */
  correction: PageRef[];
  marking: boolean;
  /** Null when the teacher did not send the grades. */
  result: {
    /** Null when the child has none, after an absence for example. */
    score: number | null;
    average: number | null;
    points: { id: string; name: string; score: number }[];
  } | null;
};
