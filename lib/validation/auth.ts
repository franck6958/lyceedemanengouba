import { z } from "zod";

/** Password policy for setting/changing a password: 8+ chars with letters and digits. */
export const passwordSchema = z
  .string()
  .min(8, "weak")
  .regex(/[A-Za-z]/, "weak")
  .regex(/\d/, "weak");

export const loginSchema = z.object({
  /** An e-mail, a pupil's matricule or a parent's phone number. */
  email: z.string().trim().min(3).max(200),
  password: z.string().min(6),
});

export type LoginValues = z.infer<typeof loginSchema>;
