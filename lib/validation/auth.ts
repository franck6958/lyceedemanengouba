import { z } from "zod";

/** Password policy for setting/changing a password: 8+ chars with letters and digits. */
export const passwordSchema = z
  .string()
  .min(8, "weak")
  .regex(/[A-Za-z]/, "weak")
  .regex(/\d/, "weak");

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    email: z.email(),
    password: passwordSchema,
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "mismatch",
    path: ["confirmPassword"],
  });

export type RegisterValues = z.infer<typeof registerSchema>;
