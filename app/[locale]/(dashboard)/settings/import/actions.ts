"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import {
  importStaffRows,
  importStudentRows,
  type ImportResult,
} from "@/lib/import-records";

export async function importStaff(rows: unknown[]): Promise<ImportResult> {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result = await importStaffRows(profile.establishmentId, rows);
  if (result.created > 0 || result.assigned > 0) {
    await logAudit(profile, "import", "staff", undefined, {
      created: result.created,
      assigned: result.assigned,
    });
    // The classes show their teachers too.
    revalidatePath("/", "layout");
  }
  return result;
}

export async function importStudents(rows: unknown[]): Promise<ImportResult> {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result = await importStudentRows(profile.establishmentId, rows);
  if (result.created > 0) {
    await logAudit(profile, "import", "students", undefined, {
      created: result.created,
    });
    revalidatePath("/students");
  }
  return result;
}
