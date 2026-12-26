import { z } from "zod";

export const staffSchema = z.object({
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  phone: z.string().optional(),
  email: z.union([z.email(), z.literal("")]).optional(),
  position: z.string().min(1),
  /** How the school writes to them. */
  civility: z.enum(["M.", "Mme", ""]).optional(),
});
export type StaffValues = z.infer<typeof staffSchema>;

export const staffAssignmentSchema = z.object({
  staff_id: z.string().min(1),
  subject_id: z.string().min(1),
  class_id: z.string().min(1),
});
export type StaffAssignmentValues = z.infer<typeof staffAssignmentSchema>;
