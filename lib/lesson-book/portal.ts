import "server-only";

/*
 * What pupils and parents see: signed lessons and the work to do, nothing of
 * the observations, absences or remarks.
 */

import { schoolToday } from "@/lib/attendance";
import { formatDate } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { localName } from "@/lib/names";

const include = {
  class: { select: { name: true } },
  subject: { select: { nameFr: true, nameEn: true } },
  staff: { select: { firstName: true, lastName: true } },
  syllabusLesson: { select: { number: true, title: true } },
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
  /** The syllabus lesson, when there is one: "7 · Thalès". */
  title: string | null;
  lesson: string;
  homework: string | null;
  dueDate: string | null;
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
    subject: localName(n.subject, locale),
    teacher: n.staff ? `${n.staff.lastName} ${n.staff.firstName}` : null,
    date: formatDate(n.date),
    title: n.syllabusLesson
      ? `${n.syllabusLesson.number} · ${n.syllabusLesson.title}`
      : null,
    lesson: n.lesson,
    homework: n.homework,
    dueDate: n.dueDate ? formatDate(n.dueDate) : null,
  });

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
      status: { not: "draft" },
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
    where: { classId, status: { not: "draft" } },
    include,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
  return notes.map(toEntry(locale));
}
