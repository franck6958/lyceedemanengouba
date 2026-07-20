import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

export const createUserAccountSchema = z
  .object({
    email: z.email(),
    password: passwordSchema,
    role: z.enum([
      "super_admin",
      "direction",
      "censeur",
      "secretariat",
      "enseignant",
      "eleve",
    ]),
    section_scope: z.enum(["FR", "EN", "BOTH"]).optional(),
    staff_id: z.string().optional(),
    student_id: z.string().optional(),
  })
  .refine((data) => data.role !== "eleve" || !!data.student_id, {
    message: "Un élève doit être lié à un dossier élève.",
    path: ["student_id"],
  });
export type CreateUserAccountValues = z.infer<typeof createUserAccountSchema>;
