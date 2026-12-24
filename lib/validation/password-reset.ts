import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

export const CODE_LENGTH = 6;
export const CODE_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;
export const RESEND_SECONDS = 60;

export const resetEmailSchema = z.object({ email: z.email().max(200) });
export const resetCodeSchema = z.object({
  id: z.string().min(1).max(60),
  code: z.string().regex(/^\d{6}$/),
});
export const newPasswordSchema = z
  .object({
    password: passwordSchema.max(72, "weak"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "mismatch",
    path: ["confirm"],
  });
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;
