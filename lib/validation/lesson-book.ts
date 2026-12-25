import { z } from "zod";
import { LESSON_KINDS, LESSON_STEPS } from "@/lib/lesson-session";

const text = (max: number) => z.string().trim().max(max);
const optional = (max: number) =>
  text(max)
    .nullable()
    .transform((value) => value || null);
const time = z.iso.time({ precision: -1 });

const content = {
  kind: z.enum(LESSON_KINDS),
  title: optional(150),
  lesson: text(2000),
  steps: z
    .partialRecord(z.enum(LESSON_STEPS), text(2000))
    .transform((steps) =>
      Object.fromEntries(Object.entries(steps).filter(([, value]) => value))
    ),
  context: optional(1000),
  expectedAction: optional(1000),
  resources: optional(1000),
  materials: optional(1000),
  homework: optional(1000),
  dueDate: z
    .union([z.iso.date(), z.literal("")])
    .nullable()
    .transform((value) => value || null),
  observations: optional(1000),
  remediation: optional(1000),
};

/** Homework comes with the day it is due, not before the lesson. */
const dueInTime = (
  c: { homework: string | null; dueDate: string | null },
  date: string
) => !c.homework || (!!c.dueDate && c.dueDate >= date);

export const sessionSchema = z
  .object({
    /** Null to write a new one. */
    id: z.string().min(1).nullable(),
    version: z.number().int(),
    classId: z.string().min(1),
    subjectId: z.string().min(1),
    date: z.iso.date(),
    startTime: time,
    endTime: time,
    sequenceId: z.string().min(1).nullable(),
    sign: z.boolean(),
    content: z.object(content),
  })
  .refine((s) => s.startTime < s.endTime, { path: ["endTime"] })
  .refine((s) => !s.sign || !!s.content.lesson, { path: ["lesson"] })
  // A draft may still be missing its date.
  .refine((s) => !s.sign || dueInTime(s.content, s.date), {
    path: ["dueDate"],
  });
export type SessionValues = z.input<typeof sessionSchema>;

export const correctionSchema = z.object({
  id: z.string().min(1),
  version: z.number().int(),
  reason: text(500).min(1),
  content: z.object({ ...content, lesson: text(2000).min(1) }),
});
export type CorrectionValues = z.input<typeof correctionSchema>;
export { dueInTime };
