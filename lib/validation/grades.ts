import { z } from "zod";
import { REMARK_MAX_LENGTH } from "@/lib/council-messages";
import { YEAR_DECISIONS } from "@/lib/report-card-fields";

export const termSchema = z.object({
  school_year_id: z.string().min(1),
  section_id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().min(1).max(10),
});
export type TermValues = z.infer<typeof termSchema>;

export const termStartSchema = z.object({
  term_id: z.string().min(1),
  starts_on: z.iso.date().nullable(),
});
export type TermStartValues = z.infer<typeof termStartSchema>;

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

const conductValue = z.number().min(0).max(999).nullable();

export const remarkSchema = z.object({
  student_id: z.string().min(1),
  term_id: z.string().min(1),
  remark: z.string().trim().max(REMARK_MAX_LENGTH),
  /** False while a whole class is being decided: its parents are told together,
   *  once the report cards are sent. */
  notify_results: z.boolean().optional(),
  /** Conduct figures and council decisions; only sent by those who may set them. */
  details: z
    .object({
      absenceHours: conductValue,
      unjustifiedHours: conductValue,
      detentionHours: conductValue,
      exclusionDays: conductValue,
      workBlame: z.boolean().nullable(),
      conductWarning: z.boolean().nullable(),
      conductBlame: z.boolean().nullable(),
      honourRoll: z.boolean().nullable(),
      encouragements: z.boolean().nullable(),
      congratulations: z.boolean().nullable(),
      /** Only sent for the last term of the year; left as it is otherwise. */
      decision: z.enum(YEAR_DECISIONS).nullable().optional(),
    })
    .optional(),
});
export type RemarkValues = z.infer<typeof remarkSchema>;
