import "server-only";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { canViewClassCards } from "@/lib/school-cards";

/**
 * Classes whose pupils the staff may look at: a teacher, those where they have
 * a lesson and the one they are the main teacher of; the others, every class.
 * Nothing is stored: it follows the lessons the administration gives out.
 */
export function visibleClasses(profile: SessionProfile): Prisma.ClassWhereInput {
  const { establishmentId } = profile;
  if (profile.role !== "enseignant") return { establishmentId };
  const staffId = profile.staffId ?? "";
  return {
    establishmentId,
    OR: [{ mainTeacherId: staffId }, { staffAssignments: { some: { staffId } } }],
  };
}

/** The pupils of those classes this year. */
export function visibleStudents(profile: SessionProfile): Prisma.StudentWhereInput {
  const { establishmentId } = profile;
  if (profile.role !== "enseignant") return { establishmentId };
  return {
    establishmentId,
    enrollments: {
      some: { schoolYear: { isCurrent: true }, class: visibleClasses(profile) },
    },
  };
}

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
