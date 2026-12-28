import "server-only";
import type { SessionProfile } from "@/lib/auth/session";
import { cardUrl } from "@/lib/card-token";
import { fold } from "@/lib/fold";
import type { Prisma } from "@/lib/generated/prisma/client";
import { canPortalViewStudent } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import { isTestPhoto, studentPhotoUrl } from "@/lib/student-photo";
import { ADMIN_ROLES } from "@/lib/roles";
import { classSeries, type CardField, type SchoolCard } from "@/lib/school-card";

// ---------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------

type TaughtClass = { mainTeacherId: string | null };

const isMainTeacher = (profile: SessionProfile, klass: TaughtClass) =>
  profile.role === "enseignant" &&
  profile.staffId !== null &&
  klass.mainTeacherId === profile.staffId;

/** The "surveillant" (censeur) prints any class, a teacher only the class they
 *  are the main teacher of. The administration only looks at the cards. */
export const canDownloadCards = (profile: SessionProfile, klass: TaughtClass) =>
  profile.role === "censeur" || isMainTeacher(profile, klass);

export const canViewClassCards = (
  profile: SessionProfile,
  klass: TaughtClass
) =>
  canDownloadCards(profile, klass) || ADMIN_ROLES.includes(profile.role);

/** This year's classes whose cards the user may see. */
export async function getCardClasses(profile: SessionProfile) {
  const classes = await prisma.class.findMany({
    where: {
      establishmentId: profile.establishmentId,
      schoolYear: { isCurrent: true },
    },
    select: {
      id: true,
      name: true,
      mainTeacherId: true,
      section: { select: { code: true } },
    },
    orderBy: { name: "asc" },
  });
  return classes.filter((klass) => canViewClassCards(profile, klass));
}

/** The photo is as protected as the card it is on. */
export async function canViewStudentPhoto(
  profile: SessionProfile,
  studentId: string
) {
  if (profile.role === "eleve" || profile.role === "parent") {
    return canPortalViewStudent(profile, studentId);
  }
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
  // To know who is at the counter; the cards themselves are not for them.
  if (profile.role === "intendant") return true;
  return canViewClassCards(
    profile,
    student.enrollments[0]?.class ?? { mainTeacherId: null }
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

/** Relationships are stored as typed, in French or in English. */
const FATHER = ["pere", "father", "papa"];
const MOTHER = ["mere", "mother", "maman"];

/**
 * Cards of this year's enrolled students, in alphabetical order. Nothing is
 * stored: a card always shows the student's current details. Access must be
 * checked by the caller.
 */
async function findCards(where: Prisma.EnrollmentWhereInput) {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      ...where,
      schoolYear: { isCurrent: true },
      status: { in: ["active", "repeating"] },
    },
    select: {
      schoolYear: { select: { id: true, label: true } },
      class: { select: { name: true, section: { select: { code: true } } } },
      student: {
        select: {
          id: true,
          matricule: true,
          firstName: true,
          lastName: true,
          gender: true,
          dob: true,
          pob: true,
          fatherName: true,
          motherName: true,
          establishment: { select: { name: true } },
          photo: { select: { updatedAt: true } },
          guardians: {
            select: {
              relationship: true,
              guardian: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
    },
    orderBy: [
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
    ],
  });

  return enrollments.map(({ student: s, class: klass, schoolYear }): SchoolCard => {
    // Otherwise, the parent recorded among the student's guardians.
    const parent = (words: string[]) => {
      const link = s.guardians.find((g) =>
        words.includes(fold(g.relationship).trim())
      );
      if (!link) return null;
      const { lastName, firstName } = link.guardian;
      // A single word was imported as both names.
      return lastName === firstName ? lastName : `${lastName} ${firstName}`;
    };
    const details = {
      gender: s.gender === "M" || s.gender === "F" ? s.gender : null,
      // Calendar dates are stored at midnight UTC.
      dob: s.dob
        ? s.dob.toLocaleDateString("en-GB", { timeZone: "UTC" })
        : null,
      pob: s.pob?.trim() || null,
      father: s.fatherName || parent(FATHER),
      mother: s.motherName || parent(MOTHER),
    } as const;
    const photoVersion = s.photo?.updatedAt.getTime() ?? null;
    const photoUrl = studentPhotoUrl({
      id: s.id,
      gender: s.gender,
      photoVersion,
    });
    const missing = (
      ["gender", "dob", "pob", "father", "mother"] as const
    ).filter((field): field is Exclude<CardField, "photo"> => !details[field]);

    return {
      ...details,
      studentId: s.id,
      lang: klass.section.code === "EN" ? "en" : "fr",
      school: s.establishment.name,
      year: schoolYear.label,
      matricule: s.matricule,
      lastName: s.lastName,
      firstName: s.firstName,
      className: klass.name,
      series: classSeries(klass.name),
      checkUrl: cardUrl(s.id, schoolYear.id),
      photoUrl,
      testPhoto: isTestPhoto(s.gender, photoVersion),
      missing: photoUrl ? missing : ["photo", ...missing],
    };
  });
}

export const getClassCards = (classId: string) => findCards({ classId });

export const getStudentCards = (studentIds: string[]) =>
  findCards({ studentId: { in: studentIds } });
