import "server-only";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile, UserRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import type { LessonStatus, Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** Who reads the lesson books of the school; teachers also write theirs. */
export const LESSON_BOOK_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "enseignant",
];

/** What others than the author may read. */
export const SHARED = {
  status: { in: ["signed", "visaed"] },
} satisfies Prisma.LessonNoteWhereInput;

const include = {
  class: { select: { name: true } },
  subject: { select: { nameFr: true, nameEn: true } },
  staff: { select: { firstName: true, lastName: true } },
} satisfies Prisma.LessonNoteInclude;

export type LessonEntry = {
  id: string;
  classId: string;
  className: string;
  subjectId: string;
  subject: string;
  teacher: string | null;
  /** YYYY-MM-DD */
  date: string;
  hours: string | null;
  title: string | null;
  lesson: string;
  homework: string | null;
  dueDate: string | null;
  status: LessonStatus;
};

const toEntry =
  (locale: string) =>
  (
    n: Prisma.LessonNoteGetPayload<{ include: typeof include }>
  ): LessonEntry => ({
    id: n.id,
    classId: n.classId,
    className: n.class.name,
    subjectId: n.subjectId,
    subject: locale === "en" ? n.subject.nameEn : n.subject.nameFr,
    teacher: n.staff ? `${n.staff.lastName} ${n.staff.firstName}` : null,
    date: formatDate(n.date),
    hours: n.startTime && n.endTime ? `${n.startTime} – ${n.endTime}` : null,
    title: n.title,
    lesson: n.lesson,
    status: n.status,
    homework: n.homework,
    dueDate: n.dueDate ? formatDate(n.dueDate) : null,
  });

/** The class and subject pairs a teacher has this year. */
export async function getTeachingPairs(staffId: string, locale: string) {
  const pairs = await prisma.staffAssignment.findMany({
    where: { staffId, class: { schoolYear: { isCurrent: true } } },
    select: {
      class: { select: { id: true, name: true } },
      subject: { select: { id: true, nameFr: true, nameEn: true } },
    },
    orderBy: [{ class: { name: "asc" } }, { subject: { nameFr: "asc" } }],
  });
  return pairs.map((p) => ({
    classId: p.class.id,
    className: p.class.name,
    subjectId: p.subject.id,
    subject: locale === "en" ? p.subject.nameEn : p.subject.nameFr,
  }));
}

/** Entries of a few days, for those who read them: drafts stay with their author. */
export async function getLessonEntries(
  profile: SessionProfile,
  locale: string,
  from: string,
  to: string,
  classId?: string
) {
  const notes = await prisma.lessonNote.findMany({
    where: {
      establishmentId: profile.establishmentId,
      date: { gte: new Date(from), lte: new Date(to) },
      ...(classId ? { classId } : {}),
      ...(profile.role === "enseignant"
        ? { staffId: profile.staffId ?? "" }
        : SHARED),
    },
    include,
    orderBy: [{ date: "desc" }, { startTime: "desc" }, { createdAt: "desc" }],
  });
  return notes.map(toEntry(locale));
}

/** Work to hand in from today on, soonest first. */
export async function getHomeworkDue(
  classIds: string[],
  locale: string,
  take?: number
) {
  if (classIds.length === 0) return [];
  const notes = await prisma.lessonNote.findMany({
    where: {
      classId: { in: classIds },
      ...SHARED,
      homework: { not: null },
      dueDate: { gte: new Date(schoolToday()) },
    },
    include,
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    take,
  });
  return notes.map(toEntry(locale));
}

/** The latest lessons of a class. */
export async function getClassLessons(
  classId: string,
  locale: string,
  take: number
) {
  const notes = await prisma.lessonNote.findMany({
    where: { classId, ...SHARED },
    include,
    orderBy: [{ date: "desc" }, { startTime: "desc" }, { createdAt: "desc" }],
    take,
  });
  return notes.map(toEntry(locale));
}
