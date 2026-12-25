"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canHandleAlerts } from "@/lib/student-alerts";

/** The main teacher has seen to it: the alert leaves the list. */
export async function handleStudentAlert(id: string) {
  const profile = await requireActionProfile(
    "super_admin",
    "direction",
    "censeur",
    "enseignant"
  );
  if (typeof id !== "string") return { error: "invalid" as const };
  const alert = await prisma.studentAlert.findFirst({
    where: { id, class: { establishmentId: profile.establishmentId } },
    select: { class: { select: { mainTeacherId: true } } },
  });
  if (!alert || !canHandleAlerts(profile, alert.class)) {
    return { error: "forbidden" as const };
  }
  await prisma.studentAlert.updateMany({
    where: { id, handledAt: null },
    data: { handledAt: new Date() },
  });
  await logAudit(profile, "handle", "student_alert", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}
