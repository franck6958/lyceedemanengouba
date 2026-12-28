import "server-only";
import { cache } from "react";
import { computeStudentBalance } from "@/lib/fees";
import { computeStudentYearAverage } from "@/lib/grades";
import { prisma } from "@/lib/prisma";
import { studentPhotoUrl } from "@/lib/student-photo";
import type { SessionProfile } from "@/lib/auth/session";

const withPhoto = {
  gender: true,
  photo: { select: { updatedAt: true } },
} as const;

type PhotoOwner = {
  id: string;
  gender: string | null;
  photo: { updatedAt: Date } | null;
};

const photoUrlOf = ({ id, gender, photo }: PhotoOwner) =>
  studentPhotoUrl({
    id,
    gender,
    photoVersion: photo?.updatedAt.getTime() ?? null,
  });

/** A pupil's identity photo, until they choose one for their account. Cached
 *  for the request: the layout and the profile page both need it. */
export const getOwnIdentityPhoto = cache(async (profile: SessionProfile) => {
  if (profile.role !== "eleve" || !profile.studentId) return null;
  const student = await prisma.student.findFirst({
    where: { id: profile.studentId, establishmentId: profile.establishmentId },
    select: { id: true, ...withPhoto },
  });
  return student && photoUrlOf(student);
});

export type PortalStudent = {
  id: string;
  firstName: string;
  lastName: string;
  matricule: string;
  /** Class of the current school year. */
  classId: string | null;
  className: string | null;
  photoUrl: string | null;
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
    ...withPhoto,
    enrollments: {
      where: { schoolYear: { isCurrent: true } },
      orderBy: { enrolledAt: "desc" },
      take: 1,
      select: { class: { select: { id: true, name: true } } },
    },
  } as const;
  const withClass = <
    T extends PhotoOwner & {
      enrollments: { class: { id: string; name: string } }[];
    },
  >({
    enrollments,
    ...student
  }: T) => ({
    ...student,
    classId: enrollments[0]?.class.id ?? null,
    className: enrollments[0]?.class.name ?? null,
    photoUrl: photoUrlOf(student),
  });

  if (profile.role === "eleve" && profile.studentId) {
    const student = await prisma.student.findFirst({
      where: { id: profile.studentId, establishmentId: profile.establishmentId },
      select,
    });
    return student ? [withClass(student)] : [];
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
    return links.map((l) => withClass(l.student));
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
          posterConsent: true,
          ...withPhoto,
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
    photoUrl: photoUrlOf(student),
    relationship,
    schoolYearId: enrollments[0]?.schoolYearId ?? null,
    class: enrollments[0]?.class ?? null,
  }));
}

export type Child = Awaited<ReturnType<typeof getChildren>>[number];

/**
 * Absence hours entered on this year's report cards, one row per term. They are
 * separate from the roll call, which counts days. Empty terms are left out.
 */
export async function getAbsenceHours(studentId: string) {
  const rows = await prisma.reportCardRemark.findMany({
    where: {
      studentId,
      term: { schoolYear: { isCurrent: true } },
      OR: [{ absenceHours: { not: null } }, { unjustifiedHours: { not: null } }],
    },
    select: {
      absenceHours: true,
      unjustifiedHours: true,
      term: { select: { id: true, name: true } },
    },
    orderBy: { term: { order: "asc" } },
  });
  return rows.map((r) => ({
    termId: r.term.id,
    term: r.term.name,
    total: r.absenceHours === null ? null : Number(r.absenceHours),
    unjustified:
      r.unjustifiedHours === null ? null : Number(r.unjustifiedHours),
  }));
}

/** The pupil's own record, with the class of the current school year. */
export async function getPortalStudent(profile: SessionProfile) {
  if (profile.role !== "eleve" || !profile.studentId) return null;
  const student = await prisma.student.findFirst({
    where: { id: profile.studentId, establishmentId: profile.establishmentId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      enrollments: {
        where: { schoolYear: { isCurrent: true } },
        orderBy: { enrolledAt: "desc" },
        take: 1,
        select: {
          schoolYearId: true,
          class: { select: { id: true, name: true, sectionId: true } },
        },
      },
    },
  });
  if (!student) return null;
  const { enrollments, ...rest } = student;
  return {
    ...rest,
    schoolYearId: enrollments[0]?.schoolYearId ?? null,
    class: enrollments[0]?.class ?? null,
  };
}

/** Classes whose announcements concern this account. */
export async function audienceClasses({ role, studentId, guardianId }: SessionProfile) {
  const student =
    role === "eleve" && studentId
      ? { id: studentId }
      : role === "parent" && guardianId
        ? { guardians: { some: { guardianId } } }
        : null;
  if (!student) return [];
  const enrollments = await prisma.enrollment.findMany({
    where: { student, schoolYear: { isCurrent: true } },
    select: { class: { select: { id: true, sectionId: true } } },
  });
  return enrollments.map((e) => e.class);
}

/** Announcements for everyone, for the reader's own role, and for the classes
 *  or sections of the pupil or of all the parent's children. Parents also read
 *  what is addressed to pupils. */
export async function getAnnouncementAudience(profile: SessionProfile) {
  const classes = await audienceClasses(profile);
  return {
    establishmentId: profile.establishmentId,
    OR: [
      { sectionId: null, classId: null, role: null },
      { role: profile.role },
      ...(profile.role === "parent" ? [{ role: "eleve" as const }] : []),
      ...classes.flatMap((c) => [{ sectionId: c.sectionId }, { classId: c.id }]),
    ],
  };
}

/** What a pupil, parent or teacher may read. */
export async function getAnnouncements(profile: SessionProfile, take: number) {
  return prisma.announcement.findMany({
    where: await getAnnouncementAudience(profile),
    // Read in the browser: nothing else of the author may go with it.
    select: {
      id: true,
      title: true,
      body: true,
      createdAt: true,
      editedAt: true,
      role: true,
      author: { select: { firstName: true, lastName: true } },
      section: { select: { code: true } },
      class: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export type StudentInClass = {
  id: string;
  schoolYearId: string | null;
  class: { id: string } | null;
};

/**
 * This year's figures for one child; null when not enrolled. Cached for the
 * request: the phone and the wide layout both show them.
 */
export const getChildSummary = cache(async (child: StudentInClass) => {
  if (!child.class || !child.schoolYearId) return null;
  const inClass = { studentId: child.id, classId: child.class.id };
  const [average, absences, unjustified, hours, fees] = await Promise.all([
    computeStudentYearAverage(child.id, child.class.id),
    prisma.absence.count({ where: inClass }),
    prisma.absence.count({ where: { ...inClass, justified: false } }),
    getAbsenceHours(child.id),
    computeStudentBalance(child.id, child.schoolYearId),
  ]);
  return {
    average,
    absences,
    unjustified,
    absenceHours: hours.reduce((sum, h) => sum + (h.total ?? 0), 0),
    totalDue: fees.totalDue,
    balance: fees.balance,
  };
});
