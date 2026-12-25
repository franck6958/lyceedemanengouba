import { z } from "zod";

export const lessonNoteSchema = z
  .object({
    class_id: z.string().min(1),
    subject_id: z.string().min(1),
    date: z.iso.date(),
    lesson: z.string().trim().min(1).max(1000),
    homework: z.string().trim().max(1000),
    due_date: z.union([z.iso.date(), z.literal("")]),
  })
  .refine((d) => !d.homework || (!!d.due_date && d.due_date >= d.date), {
    path: ["due_date"],
  });
export type LessonNoteValues = z.infer<typeof lessonNoteSchema>;
