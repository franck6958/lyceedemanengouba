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
