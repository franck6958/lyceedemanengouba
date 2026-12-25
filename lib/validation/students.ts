import { z } from "zod";

export const studentSchema = z.object({
  matricule: z.string().min(1),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  dob: z.string().optional(),
  pob: z.string().optional(),
  gender: z.enum(["M", "F"]).optional(),
  address: z.string().optional(),
  father_name: z.string().trim().max(120).optional(),
  mother_name: z.string().trim().max(120).optional(),
  class_id: z.string().min(1),
});
export type StudentValues = z.infer<typeof studentSchema>;

export const updateStudentSchema = studentSchema.extend({
  id: z.string().min(1),
});
export type UpdateStudentValues = z.infer<typeof updateStudentSchema>;

/** What the main teacher and the "surveillant" may correct too. */
export const studentDetailsSchema = updateStudentSchema.pick({
  id: true,
  dob: true,
  pob: true,
  gender: true,
  address: true,
  father_name: true,
  mother_name: true,
});
export type StudentDetailsValues = z.infer<typeof studentDetailsSchema>;

export const guardianSchema = z.object({
  student_id: z.string().min(1),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  phone: z.string().optional(),
  email: z.union([z.email(), z.literal("")]).optional(),
  relationship: z.string().min(1),
  is_primary: z.boolean().optional(),
});
export type GuardianValues = z.infer<typeof guardianSchema>;

export const updateGuardianSchema = guardianSchema.extend({
  guardian_id: z.string().min(1),
});
export type UpdateGuardianValues = z.infer<typeof updateGuardianSchema>;

export const enrollmentStatusSchema = z.object({
  enrollment_id: z.string().min(1),
  status: z.enum(["active", "transferred", "withdrawn", "repeating"]),
});
export type EnrollmentStatusValues = z.infer<typeof enrollmentStatusSchema>;
