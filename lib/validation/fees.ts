import { z } from "zod";

/** One class, or those of a series, or none of the two: all classes. */
const classTarget = {
  class_id: z.string().min(1).optional(),
  series: z.string().min(1).optional(),
};
export type ClassTarget = { class_id?: string; series?: string };

export const feeScheduleSchema = z.object({
  school_year_id: z.string().min(1),
  ...classTarget,
  category: z.string().trim().min(1).max(100),
  amount: z.number().int().positive(),
});
export type FeeScheduleValues = z.infer<typeof feeScheduleSchema>;

export const classInstallmentSchema = z.object({
  school_year_id: z.string().min(1),
  ...classTarget,
  label: z.string().trim().min(1).max(100),
  amount: z.number().int().positive(),
  due_date: z.iso.date(),
});
export type ClassInstallmentValues = z.infer<typeof classInstallmentSchema>;

export const installmentSchema = z.object({
  student_id: z.string().min(1),
  school_year_id: z.string().min(1),
  label: z.string().min(1).max(100),
  amount: z.number().int().positive(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type InstallmentValues = z.infer<typeof installmentSchema>;

export const momoInitiateSchema = z.object({
  student_id: z.string().min(1),
  school_year_id: z.string().min(1),
  amount: z.number().int().positive(),
  phone: z.string().min(6).max(20),
});
export type MomoInitiateValues = z.infer<typeof momoInitiateSchema>;

/** Days between two automatic reminders for the same student. */
export const REMINDER_INTERVALS = [7, 14, 30] as const;
