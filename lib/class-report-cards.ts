import "server-only";
import { prisma } from "@/lib/prisma";
import {
  COUNCIL_ROLES,
  REGISTRAR_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";

/** The administration prints any class; a teacher only the class they are the
 *  main teacher of. */
export function canPrintClassReportCards(
  profile: SessionProfile,
  klass: { mainTeacherId: string | null }
): boolean {
  if ([...COUNCIL_ROLES, ...REGISTRAR_ROLES].includes(profile.role)) return true;
  return (
    profile.role === "enseignant" &&
    profile.staffId !== null &&
    klass.mainTeacherId === profile.staffId
  );
}

/** Terms of a class that have grades, so that no empty report card is offered. */
export function getPrintableTerms(klass: {
  id: string;
  schoolYearId: string;
  sectionId: string;
}) {
  return prisma.term.findMany({
    where: {
      schoolYearId: klass.schoolYearId,
      sectionId: klass.sectionId,
      sequences: { some: { grades: { some: { classId: klass.id } } } },
    },
    select: { id: true, name: true },
    orderBy: { order: "asc" },
  });
}
