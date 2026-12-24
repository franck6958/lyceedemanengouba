import "server-only";
import { prisma } from "@/lib/prisma";
import {
  COUNCIL_ROLES,
  REGISTRAR_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";

/** Audit entry that records a class's report cards being sent to parents. */
export const REPORT_CARDS_SENT = "class_report_cards";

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

/** When the report cards of each term were last sent to parents. */
export async function getReportCardSendDates(classId: string) {
  const sent = await prisma.auditLog.findMany({
    where: { entityType: REPORT_CARDS_SENT, entityId: classId, action: "send" },
    select: { metadata: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return new Map(
    sent.map((s) => [
      (s.metadata as { term_id?: string } | null)?.term_id ?? "",
      s.createdAt,
    ])
  );
}
