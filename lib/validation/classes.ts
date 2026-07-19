import { z } from "zod";

export const subjectSchema = z.object({
  section_id: z.string().min(1),
  name_fr: z.string().min(1),
  name_en: z.string().min(1),
  code: z.string().optional(),
});
export type SubjectValues = z.infer<typeof subjectSchema>;

export const classSchema = z.object({
  section_id: z.string().min(1),
  name: z.string().min(1),
  level: z.string().min(1),
  capacity: z.number().int().min(0),
});
export type ClassValues = z.infer<typeof classSchema>;

export const classSubjectSchema = z.object({
  class_id: z.string().min(1),
  subject_id: z.string().min(1),
  coefficient: z.number().positive(),
});
export type ClassSubjectValues = z.infer<typeof classSubjectSchema>;
