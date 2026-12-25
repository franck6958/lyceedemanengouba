import type { LessonKind, Prisma } from "@/lib/generated/prisma/client";
import type { SessionValues } from "@/lib/validation/lesson-book";
import type { StepKind } from "./rules";

type NoteContent = {
  classId: string;
  subjectId: string;
  date: Date;
  startTime: string | null;
  endTime: string | null;
  enrolledCount: number | null;
  absentCount: number | null;
  sequenceId: string | null;
  syllabusLessonId: string | null;
  kind: LessonKind;
  completed: boolean;
  context: string | null;
  expectedAction: string | null;
  resources: string | null;
  lesson: string;
  steps: Prisma.JsonValue;
  materials: string | null;
  homework: string | null;
  dueDate: Date | null;
  observations: string | null;
  remediation: string | null;
};

const day = (d: Date) => d.toISOString().slice(0, 10);

/** The content of a note, as the form holds it. */
export const toValues = (n: NoteContent): SessionValues => ({
  classId: n.classId,
  subjectId: n.subjectId,
  date: day(n.date),
  startTime: n.startTime ?? "",
  endTime: n.endTime ?? "",
  enrolledCount: n.enrolledCount,
  absentCount: n.absentCount,
  sequenceId: n.sequenceId,
  syllabusLessonId: n.syllabusLessonId,
  kind: n.kind,
  completed: n.completed,
  context: n.context ?? "",
  expectedAction: n.expectedAction ?? "",
  resources: n.resources ?? "",
  lesson: n.lesson,
  steps: (n.steps ?? {}) as Partial<Record<StepKind, string>>,
  materials: n.materials ?? "",
  homework: n.homework ?? "",
  dueDate: n.dueDate ? day(n.dueDate) : "",
  observations: n.observations ?? "",
  remediation: n.remediation ?? "",
});

/** The columns a form fills. Class and subject are set apart: they decide who
 *  may write. */
export const toColumns = (v: SessionValues) => ({
  classId: v.classId,
  subjectId: v.subjectId,
  date: new Date(v.date),
  startTime: v.startTime,
  endTime: v.endTime,
  enrolledCount: v.enrolledCount,
  absentCount: v.absentCount,
  sequenceId: v.sequenceId,
  syllabusLessonId: v.syllabusLessonId,
  kind: v.kind,
  completed: v.completed && !!v.syllabusLessonId,
  context: v.context || null,
  expectedAction: v.expectedAction || null,
  resources: v.resources || null,
  lesson: v.lesson,
  steps: Object.fromEntries(Object.entries(v.steps).filter(([, text]) => text)),
  materials: v.materials || null,
  homework: v.homework || null,
  dueDate: v.homework && v.dueDate ? new Date(v.dueDate) : null,
  observations: v.observations || null,
  remediation: v.remediation || null,
});

export type ContentKey = keyof SessionValues;

/** Fields that differ between two contents, in the order of the form. */
export function changedFields(a: SessionValues, b: SessionValues) {
  const flat = (v: unknown) =>
    v && typeof v === "object"
      ? JSON.stringify(
          Object.entries(v)
            .filter(([, text]) => text)
            .sort()
        )
      : JSON.stringify(v ?? null);
  return (Object.keys(a) as ContentKey[]).filter((k) => flat(a[k]) !== flat(b[k]));
}
