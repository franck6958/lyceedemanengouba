import "server-only";
import { prisma } from "@/lib/prisma";
import type { SessionProfile } from "@/lib/auth/session";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Classes whose roll call this account may take. Teachers are limited to the
 * classes they are assigned to, which is also what links them to parents:
 * assignment → class → active enrolments → guardians. Nothing is stored, so
 * the link follows every change of assignment, enrolment or guardian.
 */
export function rollCallClassFilter(
  profile: SessionProfile
): Prisma.ClassWhereInput {
  return {
    establishmentId: profile.establishmentId,
    ...(profile.role === "enseignant"
      ? { staffAssignments: { some: { staffId: profile.staffId ?? "" } } }
      : {}),
  };
}

export function findRollCallClass(profile: SessionProfile, classId: string) {
  return prisma.class.findFirst({
    where: { ...rollCallClassFilter(profile), id: classId },
  });
}

/** Today's date (YYYY-MM-DD) at the school. */
export function schoolToday(): string {
  return schoolDay(new Date());
}

/** Calendar day at the school, as "2026-12-24". */
export function schoolDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
  }).format(date);
}

const SCHOOL_TIME = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Africa/Douala",
  hour: "2-digit",
  minute: "2-digit",
});

/** "08:15", at the school. */
export function schoolTime(date: Date): string {
  return SCHOOL_TIME.format(date);
}

/**
 * Subjects a teacher has in a class, and the one to propose for the roll call:
 * the only one, or the one on the timetable right now. Empty for other staff,
 * who take it in the name of their position.
 */
export async function getRollCallSubjects(
  profile: SessionProfile,
  classId: string,
  date: string
) {
  if (profile.role !== "enseignant" || !profile.staffId) {
    return { subjects: [], proposedId: null };
  }
  const { staffId } = profile;
  const assignments = await prisma.staffAssignment.findMany({
    where: { classId, staffId },
    select: { subject: { select: { id: true, nameFr: true, nameEn: true } } },
    orderBy: { subject: { nameFr: "asc" } },
  });
  const subjects = assignments.map((a) => a.subject);
  if (subjects.length <= 1 || date !== schoolToday()) {
    return { subjects, proposedId: subjects.length === 1 ? subjects[0].id : null };
  }
  const now = schoolTime(new Date());
  const lesson = await prisma.lesson.findFirst({
    where: {
      classId,
      staffId,
      subjectId: { in: subjects.map((s) => s.id) },
      dayOfWeek: new Date(date).getUTCDay(),
      startTime: { lte: now },
      endTime: { gt: now },
    },
    select: { subjectId: true },
  });
  return { subjects, proposedId: lesson?.subjectId ?? null };
}
