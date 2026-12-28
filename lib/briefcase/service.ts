import "server-only";
import { attachmentType, extensionOf, matchesType } from "@/lib/attachments";
import type { SessionProfile } from "@/lib/auth/session";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { CourseValues, PickValues } from "@/lib/validation/briefcase";
import {
  type CourseError,
  MAX_FILE_BYTES,
  MAX_PAGE_BYTES,
  MAX_PAGES,
  MAX_TEACHER_BYTES,
  MAX_TOTAL_BYTES,
  OFFICE_EXTENSIONS,
  pageWithin,
} from "./rules";
import { storedBytes, storeFile, sweepFiles } from "./storage";

const DAY = 24 * 60 * 60 * 1000;

export type Refused = { error: CourseError | "invalid" | "gone" };

/** A teacher with their staff record: nobody else has a briefcase. */
export const ownsBriefcase = (
  p: SessionProfile | null
): p is SessionProfile & { staffId: string } =>
  p?.role === "enseignant" && !!p.staffId;
export type Teacher = SessionProfile & { staffId: string };

const mine = (p: Teacher, id: string) => ({
  id,
  staffId: p.staffId,
  establishmentId: p.establishmentId,
});

/** Subject, classes and lesson the teacher may use. What the course already
 *  had stays valid: last year's classes are no longer theirs. */
async function checkValues(p: Teacher, v: CourseValues, courseId?: string) {
  const [assignments, before, lesson] = await Promise.all([
    prisma.staffAssignment.findMany({
      where: {
        staffId: p.staffId,
        class: {
          establishmentId: p.establishmentId,
          schoolYear: { isCurrent: true },
        },
      },
      select: { subjectId: true, classId: true },
    }),
    courseId
      ? prisma.course.findFirst({
          where: mine(p, courseId),
          select: { subjectId: true, classes: { select: { classId: true } } },
        })
      : null,
    v.syllabusLessonId
      ? prisma.syllabusLesson.findFirst({
          where: {
            id: v.syllabusLessonId,
            module: {
              syllabus: {
                establishmentId: p.establishmentId,
                subjectId: v.subjectId ?? "",
              },
            },
          },
          select: { id: true },
        })
      : null,
  ]);
  if (courseId && !before) return "gone" as const;
  if (v.syllabusLessonId && !lesson) return "invalid" as const;
  const sameSubject = before?.subjectId === v.subjectId;
  const known =
    v.subjectId === null ||
    sameSubject ||
    assignments.some((a) => a.subjectId === v.subjectId);
  const classesOk = v.classIds.every(
    (classId) =>
      assignments.some(
        (a) =>
          a.classId === classId &&
          (v.subjectId === null || a.subjectId === v.subjectId)
      ) ||
      (sameSubject && before?.classes.some((c) => c.classId === classId))
  );
  return known && classesOk ? null : ("invalid" as const);
}

const contentOf = (v: CourseValues) => ({
  title: v.title,
  subjectId: v.subjectId,
  syllabusLessonId: v.syllabusLessonId,
  shared: v.shared,
  reuse: v.reuse,
  note: v.note || null,
});

/** Opens a course; its pages are then sent one by one. */
export async function createCourse(
  p: Teacher,
  kind: "photo" | "pdf" | "images" | "office",
  v: CourseValues
): Promise<{ id: string } | Refused> {
  const problem = await checkValues(p, v);
  if (problem) return { error: problem };
  // Courses whose sending was given up.
  await prisma.course.deleteMany({
    where: {
      staffId: p.staffId,
      ready: false,
      createdAt: { lt: new Date(Date.now() - DAY) },
    },
  });
  await sweepFiles().catch(console.error);
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId: p.establishmentId, isCurrent: true },
    select: { id: true },
  });
  const { id } = await prisma.course.create({
    data: {
      ...contentOf(v),
      kind,
      establishmentId: p.establishmentId,
      staffId: p.staffId,
      schoolYearId: year?.id,
      classes: { create: [...new Set(v.classIds)].map((classId) => ({ classId })) },
    },
    select: { id: true },
  });
  return { id };
}

/** Bytes a teacher keeps in the briefcase: courses, even being sent, and exams. */
export async function usedBytes(staffId: string) {
  const [courses, exams] = await Promise.all([
    prisma.course.aggregate({ where: { staffId }, _sum: { size: true } }),
    prisma.examPage.aggregate({ where: { exam: { staffId } }, _sum: { size: true } }),
  ]);
  return (courses._sum.size ?? 0) + (exams._sum.size ?? 0);
}

/** Why a file of this size can't be kept, if it can't. */
export async function noRoom(staffId: string, size: number) {
  const [own, all] = await Promise.all([usedBytes(staffId), storedBytes()]);
  if (own + size > MAX_TEACHER_BYTES) return "file_quota" as const;
  return all + size > MAX_TOTAL_BYTES ? ("storage_full" as const) : null;
}

/** Receives one page. The same position sent again replaces it: a phone that
 *  lost the network does not know what arrived. */
export async function addPage(
  p: Teacher,
  courseId: string,
  page: { position: number; width: number; height: number },
  data: Uint8Array<ArrayBuffer>
): Promise<{ ok: true } | Refused> {
  if (!matchesType(data, "image/jpeg")) return { error: "file_type" };
  if (data.length > MAX_PAGE_BYTES) return { error: "file_size" };
  if (page.position > MAX_PAGES) return { error: "too_many_pages" };
  const full = await noRoom(p.staffId, data.length);
  if (full) return { error: full };
  return prisma.$transaction(async (db) => {
    // Locked: two pages arriving together must both count in its size.
    const open = await db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Course"
      WHERE "id" = ${courseId} AND "staffId" = ${p.staffId}
        AND "ready" = false AND "kind" <> 'office'
      FOR UPDATE`;
    if (open.length === 0) return { error: "gone" as const };
    const where = {
      courseId_position: { courseId, position: page.position },
    };
    const before = await db.coursePage.findUnique({ where });
    const fileId = await storeFile(db, {
      establishmentId: p.establishmentId,
      mime: "image/jpeg",
      data,
    });
    if (before) await db.coursePage.delete({ where });
    await db.coursePage.create({
      data: { ...page, courseId, fileId, size: data.length },
    });
    if (before) await db.storedFile.delete({ where: { id: before.fileId } });
    await db.course.update({
      where: { id: courseId },
      data: { size: { increment: data.length - (before?.size ?? 0) } },
    });
    return { ok: true as const };
  });
}

/** Receives a Word or PowerPoint file, kept as it is. */
export async function addFile(
  p: Teacher,
  courseId: string,
  name: string,
  data: Uint8Array<ArrayBuffer>
): Promise<{ ok: true } | Refused> {
  const fileName = name
    .replace(/[\p{Cc}\p{Cf}/\\]/gu, "")
    .trim()
    .slice(-150);
  const mime = attachmentType(fileName);
  if (
    !mime ||
    !OFFICE_EXTENSIONS.includes(extensionOf(fileName)) ||
    !matchesType(data, mime)
  ) {
    return { error: "file_type" };
  }
  if (data.length > MAX_FILE_BYTES) return { error: "file_size" };
  const full = await noRoom(p.staffId, data.length);
  if (full) return { error: full };
  return prisma.$transaction(async (db) => {
    const open = await db.$queryRaw<{ fileId: string | null }[]>`
      SELECT "fileId" FROM "Course"
      WHERE "id" = ${courseId} AND "staffId" = ${p.staffId}
        AND "ready" = false AND "kind" = 'office'
      FOR UPDATE`;
    if (open.length === 0) return { error: "gone" as const };
    const fileId = await storeFile(db, {
      establishmentId: p.establishmentId,
      mime,
      data,
    });
    await db.course.update({
      where: { id: courseId },
      data: { fileId, fileName, size: data.length },
    });
    const [{ fileId: before }] = open;
    if (before) await db.storedFile.delete({ where: { id: before } });
    return { ok: true as const };
  });
}

/** Everything has arrived: the course enters the briefcase. */
export async function finishCourse(
  p: Teacher,
  id: string,
  pages: number
): Promise<{ ok: true } | Refused> {
  const course = await prisma.course.findFirst({
    where: mine(p, id),
    select: {
      ready: true,
      kind: true,
      fileId: true,
      pages: { select: { position: true }, orderBy: { position: "asc" } },
    },
  });
  if (!course) return { error: "gone" };
  if (course.ready) return { ok: true };
  const complete =
    course.kind === "office"
      ? !!course.fileId
      : pages > 0 &&
        course.pages.length === pages &&
        course.pages.every((page, i) => page.position === i + 1);
  if (!complete) return { error: "failed" };
  await prisma.course.update({ where: { id }, data: { ready: true } });
  return { ok: true };
}

export async function updateCourse(
  p: Teacher,
  id: string,
  v: CourseValues
): Promise<{ ok: true } | Refused> {
  const problem = await checkValues(p, v, id);
  if (problem) return { error: problem };
  const classIds = [...new Set(v.classIds)];
  await prisma.$transaction([
    prisma.course.update({ where: { id }, data: contentOf(v) }),
    prisma.courseClass.deleteMany({
      where: { courseId: id, classId: { notIn: classIds } },
    }),
    // Those already there keep the page they reached.
    prisma.courseClass.createMany({
      data: classIds.map((classId) => ({ courseId: id, classId })),
      skipDuplicates: true,
    }),
  ]);
  return { ok: true };
}

/** Chooses the course of one lesson. */
export async function pickCourse(
  p: Teacher,
  { courseId, date, ...slot }: PickValues
): Promise<{ ok: true } | Refused> {
  const where = {
    staffId: p.staffId,
    classId: slot.classId,
    date: new Date(date),
    startTime: slot.startTime,
  };
  if (!courseId) {
    await prisma.coursePick.deleteMany({ where });
    return { ok: true };
  }
  const [course, lesson] = await Promise.all([
    prisma.course.count({ where: { ...mine(p, courseId), ready: true } }),
    prisma.lesson.count({ where: { ...slot, staffId: p.staffId } }),
  ]);
  if (!course) return { error: "gone" };
  if (!lesson) return { error: "invalid" };
  await prisma.$transaction([
    prisma.coursePick.upsert({
      where: { staffId_classId_date_startTime: where },
      create: { ...where, subjectId: slot.subjectId, courseId },
      update: { subjectId: slot.subjectId, courseId },
    }),
    // So that the page reached with this class is kept.
    prisma.courseClass.createMany({
      data: [{ courseId, classId: slot.classId }],
      skipDuplicates: true,
    }),
  ]);
  return { ok: true };
}

/** Notes the page reached, with a class or outside of any. */
export async function saveProgress(
  p: Teacher,
  {
    courseId,
    classId,
    page,
    finished,
  }: { courseId: string; classId: string | null; page: number; finished?: boolean }
) {
  const course = await prisma.course.findFirst({
    where: mine(p, courseId),
    select: { _count: { select: { pages: true } } },
  });
  if (!course) return false;
  const lastPage = pageWithin(page, course._count.pages);
  // Raw: updatedAt says when the content changed, not when it was read.
  if (classId) {
    await prisma.courseClass.updateMany({
      where: { courseId, classId },
      // Read again since: the page reached tells again.
      data: { lastPage, finished: finished ?? null },
    });
  } else {
    await prisma.$executeRaw(
      Prisma.sql`UPDATE "Course" SET "lastPage" = ${lastPage} WHERE "id" = ${courseId}`
    );
  }
  return true;
}
