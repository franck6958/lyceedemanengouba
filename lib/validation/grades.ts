import { z } from "zod";

export const termSchema = z.object({
  school_year_id: z.string().min(1),
  section_id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().min(1).max(10),
});
export type TermValues = z.infer<typeof termSchema>;

export const sequenceSchema = z.object({
  term_id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().min(1).max(10),
});
export type SequenceValues = z.infer<typeof sequenceSchema>;

export const gradeEntrySchema = z.object({
  student_id: z.string().min(1),
  score: z.number().min(0).max(20).nullable(),
});
export type GradeEntryValues = z.infer<typeof gradeEntrySchema>;

export const gradesBatchSchema = z.object({
  class_id: z.string().min(1),
  subject_id: z.string().min(1),
  sequence_id: z.string().min(1),
  grades: z.array(gradeEntrySchema),
});
export type GradesBatchValues = z.infer<typeof gradesBatchSchema>;

export const remarkSchema = z.object({
  student_id: z.string().min(1),
  term_id: z.string().min(1),
  remark: z.string().min(1),
  decision: z.string().optional(),
});
export type RemarkValues = z.infer<typeof remarkSchema>;
