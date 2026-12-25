import { z } from "zod";

export const feeScheduleSchema = z.object({
  school_year_id: z.string().min(1),
  class_id: z.string().optional(),
  category: z.string().min(1),
  amount: z.number().int().positive(),
});
export type FeeScheduleValues = z.infer<typeof feeScheduleSchema>;

export const paymentSchema = z.object({
  student_id: z.string().min(1),
  school_year_id: z.string().min(1),
  amount: z.number().int().positive(),
  method: z.enum(["cash", "mobile_money"]),
  reference: z.string().optional(),
});
export type PaymentValues = z.infer<typeof paymentSchema>;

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
