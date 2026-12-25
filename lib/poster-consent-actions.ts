"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { mayEditStudent } from "@/lib/student-access";

/** The parent's answer, or the one they gave the school on paper. */
export async function setPosterConsent(studentId: string, consent: boolean) {
  const profile = await requireActionProfile(
    "parent",
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );
  const allowed =
    profile.role === "parent"
      ? await canPortalViewStudent(profile, studentId)
      : await mayEditStudent(profile, studentId);
  if (!allowed) return { error: "forbidden" as const };

  await prisma.student.update({
    where: { id: studentId },
    data: { posterConsent: consent === true, posterConsentAt: new Date() },
  });
  await logAudit(profile, "poster_consent", "student", studentId, {
    consent: consent === true,
  });
  revalidatePath("/", "layout");
  return { success: true as const };
}
