import "server-only";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canViewClassCards } from "@/lib/school-cards";

/**
 * Who may correct a student's details and those of their parents: the
 * administration, the "surveillant" (censeur) and the main teacher of the
 * student's class. The same people who see to it that the card is right.
 */
export const canEditRecord = canViewClassCards;

/** Whether the user may correct this student's record; false if it is unknown. */
export async function mayEditStudent(profile: SessionProfile, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, establishmentId: profile.establishmentId },
    select: {
      enrollments: {
        where: { schoolYear: { isCurrent: true } },
        select: { class: { select: { mainTeacherId: true } } },
      },
    },
  });
  if (!student) return false;
  return canEditRecord(
    profile,
    student.enrollments[0]?.class ?? { mainTeacherId: null }
  );
}
