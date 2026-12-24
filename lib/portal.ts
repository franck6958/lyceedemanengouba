import "server-only";
import { cache } from "react";
import { computeStudentBalance } from "@/lib/fees";
import { computeStudentYearAverage } from "@/lib/grades";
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

/** The parent's own record, or null for any other role. */
export async function getPortalGuardian(profile: SessionProfile) {
  if (profile.role !== "parent" || !profile.guardianId) return null;
  return findGuardian(profile.guardianId, profile.establishmentId);
}

// Cached for the request: the layout and the page both need it.
const findGuardian = cache((id: string, establishmentId: string) =>
  prisma.guardian.findFirst({
    where: { id, establishmentId },
    select: { firstName: true, lastName: true, phone: true },
  })
);

/** A parent's children with their class for the current school year. */
export async function getChildren(profile: SessionProfile) {
  if (profile.role !== "parent" || !profile.guardianId) return [];
  const links = await prisma.studentGuardian.findMany({
    where: {
      guardianId: profile.guardianId,
      student: { establishmentId: profile.establishmentId },
    },
    select: {
      relationship: true,
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          matricule: true,
          dob: true,
          enrollments: {
            where: { schoolYear: { isCurrent: true } },
            orderBy: { enrolledAt: "desc" },
            take: 1,
            select: {
              schoolYearId: true,
              class: {
                select: {
                  id: true,
                  name: true,
                  section: { select: { code: true } },
                  mainTeacher: { select: { firstName: true, lastName: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ isPrimary: "desc" }, { student: { lastName: "asc" } }],
  });
  return links.map(({ relationship, student: { enrollments, ...student } }) => ({
    ...student,
    relationship,
    schoolYearId: enrollments[0]?.schoolYearId ?? null,
    class: enrollments[0]?.class ?? null,
  }));
}

export type Child = Awaited<ReturnType<typeof getChildren>>[number];

/** This year's figures for one child; null when not enrolled. */
export async function getChildSummary(child: Child) {
  if (!child.class || !child.schoolYearId) return null;
  const inClass = { studentId: child.id, classId: child.class.id };
  const [average, absences, unjustified, fees] = await Promise.all([
    computeStudentYearAverage(child.id, child.class.id),
    prisma.absence.count({ where: inClass }),
    prisma.absence.count({ where: { ...inClass, justified: false } }),
    computeStudentBalance(child.id, child.schoolYearId),
  ]);
  return {
    average,
    absences,
    unjustified,
    totalDue: fees.totalDue,
    balance: fees.balance,
  };
}
