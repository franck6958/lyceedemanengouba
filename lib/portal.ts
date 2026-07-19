import "server-only";
import { prisma } from "@/lib/prisma";
import type { SessionProfile } from "@/lib/auth/session";

export type PortalStudent = {
  id: string;
  firstName: string;
  lastName: string;
  matricule: string;
};

/**
 * Students a portal user (élève / parent) is allowed to see.
 * - élève  → their own linked student record.
 * - parent → every student linked to their guardian record.
 * Establishment scoping is enforced so a portal user never crosses tenants.
 */
export async function getPortalStudents(
  profile: SessionProfile
): Promise<PortalStudent[]> {
  const select = {
    id: true,
    firstName: true,
    lastName: true,
    matricule: true,
  } as const;

  if (profile.role === "eleve" && profile.studentId) {
    const student = await prisma.student.findFirst({
      where: { id: profile.studentId, establishmentId: profile.establishmentId },
      select,
    });
    return student ? [student] : [];
  }

  if (profile.role === "parent" && profile.guardianId) {
    const links = await prisma.studentGuardian.findMany({
      where: {
        guardianId: profile.guardianId,
        student: { establishmentId: profile.establishmentId },
      },
      include: { student: { select } },
      orderBy: [{ isPrimary: "desc" }, { student: { lastName: "asc" } }],
    });
    return links.map((l) => l.student);
  }

  return [];
}

export type PortalContext = {
  students: PortalStudent[];
  active: PortalStudent | null;
};

/** Resolve the active student for a portal page from an optional `?child=` param. */
export async function resolvePortalContext(
  profile: SessionProfile,
  requestedId?: string
): Promise<PortalContext> {
  const students = await getPortalStudents(profile);
  const active =
    (requestedId && students.find((s) => s.id === requestedId)) ||
    students[0] ||
    null;
  return { students, active };
}

/** Authorization guard: can this portal user view the given student? */
export async function canPortalViewStudent(
  profile: SessionProfile,
  studentId: string
): Promise<boolean> {
  const students = await getPortalStudents(profile);
  return students.some((s) => s.id === studentId);
}
