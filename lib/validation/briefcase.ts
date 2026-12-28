import { z } from "zod";

const id = z.string().min(1).max(40);

/** How a course is put away in the briefcase. */
export const courseValuesSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    subjectId: id.nullable(),
    classIds: z.array(id).max(40),
    syllabusLessonId: id.nullable(),
    shared: z.boolean(),
    reuse: z.boolean(),
    note: z.string().trim().max(1000),
  })
  // Shared with nobody would only look shared.
  .refine((v) => !v.shared || v.classIds.length > 0, { path: ["shared"] });
export type CourseValues = z.infer<typeof courseValuesSchema>;

export const courseKindSchema = z.enum(["photo", "pdf", "images", "office"]);

export const pickSchema = z.object({
  classId: id,
  subjectId: id,
  date: z.iso.date(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** Null to go back to no course. */
  courseId: id.nullable(),
});
export type PickValues = z.infer<typeof pickSchema>;

export const progressSchema = z.object({
  courseId: id,
  classId: id.nullable(),
  page: z.number().int().min(1).max(1000),
});
