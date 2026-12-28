import { z } from "zod";
import { CODE_LENGTH, normalizeCode, phoneKey } from "@/lib/access-code-format";
import { RELATIONSHIPS } from "@/lib/validation/account-request";
import { passwordSchema } from "@/lib/validation/auth";

const text = (max: number) => z.string().trim().min(1, "required").max(max);

const coupon = {
  matricule: text(40),
  code: z
    .string()
    .max(40)
    .refine((code) => normalizeCode(code).length === CODE_LENGTH, "code"),
};
const account = {
  ...coupon,
  /** Useful for a forgotten password, but many families have none. */
  email: z.union([z.literal(""), z.email("email").max(200)]).optional(),
  password: passwordSchema.max(72, "weak"),
};

export const pupilAccessSchema = z.object(account);
export type PupilAccessValues = z.infer<typeof pupilAccessSchema>;

export const parentAccessSchema = z.object({
  ...account,
  last_name: text(100),
  first_name: text(100),
  relationship: z.enum(RELATIONSHIPS, "required"),
  phone: z
    .string()
    .trim()
    .max(25)
    .refine((phone) => phoneKey(phone) !== null, "phone"),
  /** Said yes to a new password for the account that has this number. */
  replace: z.boolean().optional(),
});
export type ParentAccessValues = z.infer<typeof parentAccessSchema>;

export const addChildSchema = z.object(coupon);
export type AddChildValues = z.infer<typeof addChildSchema>;
