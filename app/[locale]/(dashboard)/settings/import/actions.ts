"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  importStudentRowSchema,
  importStaffRowSchema,
} from "@/lib/validation/import";

export type ImportResult = {
  created: number;
  skipped: number;
  errors: { row: number; message: string }[];
  warnings: { row: number; message: string }[];
};

const MAX_ROWS = 2000;

function isUniqueViolation(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "code" in e &&
    (e as { code?: string }).code === "P2002"
  );
}

export async function importStaff(rows: unknown[]): Promise<ImportResult> {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result: ImportResult = { created: 0, skipped: 0, errors: [], warnings: [] };

  if (!Array.isArray(rows) || rows.length === 0) return result;
  if (rows.length > MAX_ROWS) {
    result.errors.push({ row: 0, message: "too_many_rows" });
    return result;
  }

  for (let i = 0; i < rows.length; i++) {
    const parsed = importStaffRowSchema.safeParse(rows[i]);
    if (!parsed.success) {
      result.skipped++;
      result.errors.push({
        row: i + 1,
        message: parsed.error.issues[0]?.message ?? "invalid",
      });
      continue;
    }
    try {
      await prisma.staff.create({
        data: {
          establishmentId: profile.establishmentId,
          lastName: parsed.data.lastName,
          firstName: parsed.data.firstName,
          position: parsed.data.position || "Enseignant",
          phone: parsed.data.phone || null,
          email: parsed.data.email || null,
        },
      });
      result.created++;
    } catch (e) {
      result.skipped++;
      result.errors.push({
        row: i + 1,
        message: e instanceof Error ? e.message : "error",
      });
    }
  }

  if (result.created > 0) {
    await logAudit(profile, "import", "staff", undefined, {
      created: result.created,
    });
    revalidatePath("/staff");
  }
  return result;
}

export async function importStudents(rows: unknown[]): Promise<ImportResult> {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const result: ImportResult = { created: 0, skipped: 0, errors: [], warnings: [] };

  if (!Array.isArray(rows) || rows.length === 0) return result;
  if (rows.length > MAX_ROWS) {
    result.errors.push({ row: 0, message: "too_many_rows" });
    return result;
  }

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });
  const classes = currentYear
    ? await prisma.class.findMany({
        where: { schoolYearId: currentYear.id },
        select: { id: true, name: true },
      })
    : [];
  const classByName = new Map(
    classes.map((c) => [c.name.toLowerCase().trim(), c.id])
  );

  for (let i = 0; i < rows.length; i++) {
    const parsed = importStudentRowSchema.safeParse(rows[i]);
    if (!parsed.success) {
      result.skipped++;
      result.errors.push({
        row: i + 1,
        message: parsed.error.issues[0]?.message ?? "invalid",
      });
      continue;
    }
    const d = parsed.data;
    const matricule =
      d.matricule && d.matricule.length > 0
        ? d.matricule
        : `IMP-${randomUUID().slice(0, 8).toUpperCase()}`;

    let classId: string | undefined;
    if (d.className) {
      classId = classByName.get(d.className.toLowerCase().trim());
      if (!classId) {
        result.warnings.push({
          row: i + 1,
          message: `class_not_found:${d.className}`,
        });
      }
    }

    try {
      await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: {
            establishmentId: profile.establishmentId,
            matricule,
            lastName: d.lastName,
            firstName: d.firstName,
            gender: d.gender || null,
            dob: d.dob ? new Date(d.dob) : null,
            pob: d.pob || null,
            address: d.address || null,
            fatherName: d.fatherName || null,
            motherName: d.motherName || null,
          },
        });

        if (classId && currentYear) {
          await tx.enrollment.create({
            data: {
              studentId: student.id,
              classId,
              schoolYearId: currentYear.id,
            },
          });
        }

        if (d.guardianName) {
          const parts = d.guardianName.trim().split(/\s+/);
          const guardian = await tx.guardian.create({
            data: {
              establishmentId: profile.establishmentId,
              lastName: parts[0],
              firstName: parts.slice(1).join(" ") || parts[0],
              phone: d.guardianPhone || null,
            },
          });
          await tx.studentGuardian.create({
            data: {
              studentId: student.id,
              guardianId: guardian.id,
              relationship: d.guardianRelationship || "Tuteur",
              isPrimary: true,
            },
          });
        }
      });
      result.created++;
    } catch (e) {
      result.skipped++;
      result.errors.push({
        row: i + 1,
        message: isUniqueViolation(e)
          ? `duplicate_matricule:${matricule}`
          : e instanceof Error
            ? e.message
            : "error",
      });
    }
  }

  if (result.created > 0) {
    await logAudit(profile, "import", "students", undefined, {
      created: result.created,
    });
    revalidatePath("/students");
  }
  return result;
}
