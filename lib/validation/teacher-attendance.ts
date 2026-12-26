import { z } from "zod";
import { REASONS } from "@/lib/teacher-attendance/rules";

export const TEXT_MAX = 500;
/** The host takes 4.5 MB a request. The browser reduces photos, not PDFs. */
export const PROOF_MAX_BYTES = 4_000_000;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = z
  .string()
  .trim()
  .max(TEXT_MAX)
  .optional()
  .transform((v) => v || null);

export const lessonRefSchema = z.object({
  staffId: z.string().min(1),
  classId: z.string().min(1),
  date: z.iso.date(),
  startTime: time,
});
export type LessonRefValues = z.infer<typeof lessonRefSchema>;

export const decisionSchema = z.object({
  to: z.enum(["absent", "present", "late", "cancelled"]),
  lateMinutes: z.number().int().min(1).max(600).optional(),
  note: z.string().trim().max(TEXT_MAX).optional(),
});
export type DecisionValues = z.infer<typeof decisionSchema>;

export const changeSchema = z.object({
  move: z
    .object({
      date: z.iso.date(),
      startTime: time,
      endTime: time,
      room: z
        .string()
        .trim()
        .max(60)
        .transform((v) => v || null),
    })
    .nullable(),
  reason: text,
});
export type ChangeValues = z.input<typeof changeSchema>;

export const givenSchema = z.object({ reason: z.enum(REASONS), comment: text });
export const periodSchema = z.object({
  startsAt: z.iso.datetime({ local: true }),
  endsAt: z.iso.datetime({ local: true }),
});
export const answerSchema = z.object({
  id: z.string().min(1),
  accepted: z.boolean(),
  reply: text,
});

const minutes = (min: number, max: number) => z.number().int().min(min).max(max);
export const settingsSchema = z
  .object({
    mode: z.enum(["off", "trial", "live"]),
    earlyMinutes: minutes(0, 60),
    lateMinutes: minutes(0, 60),
    alertMinutes: minutes(1, 120),
    autoConfirmMinutes: minutes(1, 240),
    reminderHours: minutes(1, 240),
    justifyHours: minutes(2, 720),
  })
  .refine((v) => v.reminderHours < v.justifyHours, { path: ["reminderHours"] })
  .refine((v) => v.lateMinutes <= v.alertMinutes, { path: ["lateMinutes"] });
export type SettingsValues = z.infer<typeof settingsSchema>;

/** Empty: every teacher. */
export const followedSchema = z.array(z.string().min(1)).max(500);

export const placeSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    radius: minutes(50, 2000),
  })
  .nullable();
export type PlaceValues = z.infer<typeof placeSchema>;

export const roomNameSchema = z.string().trim().min(1).max(60);
