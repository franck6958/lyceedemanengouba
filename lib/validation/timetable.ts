import { z } from "zod";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const lessonSchema = z
  .object({
    class_id: z.string().min(1),
    subject_id: z.string().min(1),
    staff_id: z.string().optional(),
    day_of_week: z.number().int().min(1).max(6),
    start_time: z.string().regex(timeRegex),
    end_time: z.string().regex(timeRegex),
    room: z.string().optional(),
  })
  .refine((v) => v.start_time < v.end_time, {
    message: "end_before_start",
    path: ["end_time"],
  });
export type LessonValues = z.infer<typeof lessonSchema>;
