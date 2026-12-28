"use server";

import { revalidatePath } from "next/cache";
import { actionFailed } from "@/lib/action-error";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { saveRollCall } from "@/lib/roll-call";
import {
  sanctionSchema,
  type AbsencesBatchValues,
  type SanctionValues,
} from "@/lib/validation/discipline";

export async function saveAbsences(values: AbsencesBatchValues) {
  return saveRollCall(
    await requireActionProfile(
      "super_admin",
      "direction",
      "censeur",
      "enseignant"
    ),
    values
  );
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
    return actionFailed(error);
  }

  await logAudit(profile, "create", "sanction", sanctionId);
  revalidatePath("/", "layout");
  return { success: true as const };
}
