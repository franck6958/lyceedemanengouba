import { z } from "zod";
import { splitClasses } from "@/lib/import-fields";

const opt = (max: number) => z.string().trim().max(max).optional();

/** True only for a real calendar date in strict YYYY-MM-DD form. */
function isRealDate(s: string): boolean {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d
  );
}

const dobField = z
  .union([z.literal(""), z.string().refine(isRealDate, "dob_format")])
  .optional();

export const importStudentRowSchema = z.object({
  matricule: opt(50),
  lastName: z.string().trim().min(1, "lastName_required").max(100),
  firstName: z.string().trim().min(1, "firstName_required").max(100),
  gender: z.enum(["", "M", "F"], "gender_format").optional(),
  dob: dobField,
  pob: opt(120),
  address: opt(200),
  fatherName: opt(120),
  motherName: opt(120),
  className: opt(100),
  guardianName: opt(120),
  guardianPhone: opt(40),
  guardianRelationship: opt(60),
});
export type ImportStudentRow = z.infer<typeof importStudentRowSchema>;

export const importStaffRowSchema = z
  .object({
    lastName: z.string().trim().min(1, "lastName_required").max(100),
    firstName: z.string().trim().min(1, "firstName_required").max(100),
    position: opt(100),
    phone: opt(40),
    email: z
      .union([z.literal(""), z.string().trim().email("email_format")])
      .optional(),
    subjectName: opt(100),
    classNames: opt(1000),
  })
  // One says nothing without the other.
  .refine((row) => !row.subjectName || splitClasses(row.classNames).length, "classes_missing")
  .refine((row) => row.subjectName || !splitClasses(row.classNames).length, "subject_missing");
export type ImportStaffRow = z.infer<typeof importStaffRowSchema>;
