"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { notifyStudentGuardians, absenceTemplate } from "@/lib/notifications";
import {
  absencesBatchSchema,
  sanctionSchema,
  type AbsencesBatchValues,
  type SanctionValues,
} from "@/lib/validation/discipline";

export async function saveAbsences(values: AbsencesBatchValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );
  const parsed = absencesBatchSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const date = new Date(parsed.data.date);

  try {
    await prisma.$transaction(
      parsed.data.entries.map((entry) =>
        entry.absent
          ? prisma.absence.upsert({
              where: {
                studentId_date: { studentId: entry.student_id, date },
              },
              create: {
                studentId: entry.student_id,
                classId: parsed.data.class_id,
                date,
                justified: entry.justified,
                justification: entry.justification || null,
                recordedById: profile.staffId,
              },
              update: {
                justified: entry.justified,
                justification: entry.justification || null,
                recordedById: profile.staffId,
              },
            })
          : prisma.absence.deleteMany({
              where: { studentId: entry.student_id, date },
            })
      )
    );
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "update", "absences", parsed.data.class_id, {
    date: parsed.data.date,
  });

  // Notify guardians of the students marked absent (best-effort).
  const absentEntries = parsed.data.entries.filter((e) => e.absent);
  if (absentEntries.length > 0) {
    const students = await prisma.student.findMany({
      where: { id: { in: absentEntries.map((e) => e.student_id) } },
      select: { id: true, firstName: true, lastName: true },
    });
    const nameById = new Map(
      students.map((s) => [s.id, `${s.lastName} ${s.firstName}`])
    );
    await Promise.all(
      absentEntries.map((entry) =>
        notifyStudentGuardians(
          profile.establishmentId,
          entry.student_id,
          "absence_recorded",
          (locale) =>
            absenceTemplate(locale, {
              studentName: nameById.get(entry.student_id) ?? "",
              date: parsed.data.date,
              justified: entry.justified,
            })
        )
      )
    );
  }

  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function createSanction(values: SanctionValues) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur"
  );
  const parsed = sanctionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  let sanctionId: string;
  try {
    const sanction = await prisma.sanction.create({
      data: {
        studentId: parsed.data.student_id,
        type: parsed.data.type,
        reason: parsed.data.reason,
        date: new Date(parsed.data.date),
        decidedById: profile.staffId,
      },
    });
    sanctionId = sanction.id;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "create", "sanction", sanctionId);
  revalidatePath("/", "layout");
  return { success: true as const };
}
