import { z } from "zod";

const time = z.union([
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  z.literal(""),
]);

export const schoolEventSchema = z
  .object({
    kind: z.enum(["exam", "council"]),
    title: z.string().trim().min(1).max(100),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
    start_time: time,
    end_time: time,
    room: z.string().trim().max(60),
    note: z.string().trim().max(500),
    /** Empty for the whole school. */
    section_id: z.string(),
    class_id: z.string(),
  })
  .refine((d) => d.end_date >= d.start_date, { path: ["end_date"] })
  .refine(
    (d) =>
      !d.end_time ||
      (!!d.start_time &&
        (d.end_date > d.start_date || d.end_time > d.start_time)),
    { path: ["end_time"] }
  );
export type SchoolEventValues = z.infer<typeof schoolEventSchema>;
