import { z } from "zod";

export const absenceEntrySchema = z.object({
  student_id: z.string().min(1),
  absent: z.boolean(),
  late: z.boolean().default(false),
  justified: z.boolean(),
  justification: z.string().optional(),
});
export type AbsenceEntryValues = z.infer<typeof absenceEntrySchema>;

export const absencesBatchSchema = z.object({
  class_id: z.string().min(1),
  date: z.iso.date(),
  /** Only asked from teachers with several subjects in the class. */
  subject_id: z.string().optional(),
  /** Start of the lesson; left out when the day has a single roll call. */
  at: z.iso.time({ precision: -1 }).optional(),
  /** The lesson was not given, someone else takes the roll call. */
  teacher_absent: z.boolean().default(false),
  entries: z.array(absenceEntrySchema),
});
export type AbsencesBatchValues = z.input<typeof absencesBatchSchema>;

export const sanctionSchema = z.object({
  student_id: z.string().min(1),
  type: z.string().min(1),
  reason: z.string().min(1),
  date: z.string().min(1),
});
export type SanctionValues = z.infer<typeof sanctionSchema>;
