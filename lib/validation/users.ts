import { z } from "zod";
import { RELATIONSHIPS } from "@/lib/validation/account-request";
import { passwordSchema } from "@/lib/validation/auth";

/** staff_id value asking for a new staff record instead of an existing one. */
export const NEW_STAFF = "new";

const roleSchema = z.enum([
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
  "enseignant",
  "intendant",
  "eleve",
  "parent",
]);
const sectionScopeSchema = z.enum(["FR", "EN", "BOTH"]);

export const changeRoleSchema = z.object({
  role: roleSchema,
  section_scope: sectionScopeSchema,
});
export type ChangeRoleValues = z.infer<typeof changeRoleSchema>;

export const createUserAccountSchema = z
  .object({
    // Signing in looks for the address in lower case.
    email: z.email().transform((e) => e.toLowerCase()),
    password: passwordSchema,
    role: z.enum([...roleSchema.options, "inspecteur"]),
    section_scope: sectionScopeSchema.optional(),
    staff_id: z.string().optional(),
    staff_last_name: z.string().trim().max(100).optional(),
    staff_first_name: z.string().trim().max(100).optional(),
    student_id: z.string().optional(),
    guardian_id: z.string().optional(),
    /** Inspectors have no record: their name is kept on the account. */
    display_name: z.string().trim().max(100).optional(),
    /** Last day of an inspector; empty = no limit. */
    ends_on: z.union([z.iso.date(), z.literal("")]).optional(),
  })
  .refine(
    (data) => data.role !== "inspecteur" || (data.display_name ?? "").length > 1,
    { message: "Le nom est obligatoire.", path: ["display_name"] }
  )
  .refine((data) => data.role !== "eleve" || !!data.student_id, {
    message: "Un élève doit être lié à un dossier élève.",
    path: ["student_id"],
  })
  .refine((data) => data.role !== "enseignant" || !!data.staff_id, {
    message: "Un enseignant doit être lié à une fiche personnel.",
    path: ["staff_id"],
  })
  .refine((data) => data.staff_id !== NEW_STAFF || !!data.staff_last_name, {
    message: "Le nom est obligatoire.",
    path: ["staff_last_name"],
  })
  .refine((data) => data.staff_id !== NEW_STAFF || !!data.staff_first_name, {
    message: "Le prénom est obligatoire.",
    path: ["staff_first_name"],
  })
  .refine((data) => data.role !== "parent" || !!data.guardian_id, {
    message: "Un parent doit être lié à une fiche tuteur.",
    path: ["guardian_id"],
  });
export type CreateUserAccountValues = z.infer<typeof createUserAccountSchema>;

/** New staff or guardian record for an account that already exists. The last
 *  two fields only concern guardians. */
export const newLinkedRecordSchema = z.object({
  last_name: z.string().trim().min(1).max(100),
  first_name: z.string().trim().min(1).max(100),
  relationship: z.enum(RELATIONSHIPS).optional(),
  student_ids: z.array(z.string().min(1)).max(20),
});
export type NewLinkedRecordValues = z.infer<typeof newLinkedRecordSchema>;
