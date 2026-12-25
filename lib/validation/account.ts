import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "mismatch",
    path: ["confirmPassword"],
  });

export const MAX_DISPLAY_NAME = 60;

/** A name in any alphabet, or nothing to go back to the default one. */
export const displayNameSchema = z
  .string()
  .transform((name) => name.trim().replace(/\s+/g, " "))
  .pipe(
    z.union([
      z.literal(""),
      z
        .string()
        .min(2)
        .max(MAX_DISPLAY_NAME)
        .regex(/^\p{L}[\p{L}\p{M}\p{N} .'’-]*$/u),
    ])
  );

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
