import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

/** Roles anyone may ask for. Never super_admin; pupils get their account from
 *  the school. */
export const ADMINISTRATION_ROLES = [
  "direction",
  "censeur",
  // Only until the school has one (lib/auth/bursar-signup.ts).
  "intendant",
] as const;
export const REQUESTABLE_ROLES = [
  "parent",
  "enseignant",
  ...ADMINISTRATION_ROLES,
] as const;
export const RELATIONSHIPS = ["mother", "father", "guardian"] as const;
export const MAX_CHILDREN = 8;

const text = (max: number) => z.string().trim().min(1, "required").max(max);

export const childSchema = z.object({
  matricule: text(40),
  dob: z.iso.date("required"),
});
export type ChildClaim = z.infer<typeof childSchema>;

const requestSchema = <T extends z.ZodType<string>>(password: T) =>
  z
    .object({
      role: z.enum(REQUESTABLE_ROLES),
      last_name: text(100),
      first_name: text(100),
      email: z.email("email").max(200),
      phone: z
        .string()
        .trim()
        .regex(/^\+?[\d\s().-]{8,25}$/, "phone"),
      password,
      subject: z.string().trim().max(100).optional(),
      relationship: z.enum(RELATIONSHIPS).optional(),
      children: z.array(childSchema).max(MAX_CHILDREN),
      /** Hidden from people; only robots fill it in. */
      website: z.string().optional(),
    })
    .refine((d) => d.role !== "enseignant" || !!d.subject, {
      message: "required",
      path: ["subject"],
    })
    .refine((d) => d.role !== "parent" || !!d.relationship, {
      message: "required",
      path: ["relationship"],
    })
    .refine((d) => d.role !== "parent" || d.children.length > 0, {
      message: "required",
      path: ["children"],
    });

export const accountRequestSchema = requestSchema(
  passwordSchema.max(72, "weak"),
);
/** With Google there is no password to choose. */
export const googleRequestSchema = requestSchema(z.string());
export type AccountRequestValues = z.infer<typeof accountRequestSchema>;
