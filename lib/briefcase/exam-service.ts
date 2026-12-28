import "server-only";
import { schoolToday } from "@/lib/attendance";
import { matchesType } from "@/lib/attachments";
import type { SessionProfile } from "@/lib/auth/session";
import type { ExamPart, Prisma } from "@/lib/generated/prisma/client";
import { IN_CLASS } from "@/lib/next-year";
import { getPortalStudents } from "@/lib/portal";
import { prisma } from "@/lib/prisma";
import type { ExamValues, SendingValues } from "@/lib/validation/briefcase";
import { MAX_EXAM_PAGES, MAX_PAGE_BYTES } from "./rules";
import { noRoom, ownsBriefcase, type Refused, type Teacher } from "./service";
import { storeFile } from "./storage";

const mine = (p: Teacher, id: string) => ({
  id,
  staffId: p.staffId,
  establishmentId: p.establishmentId,
});

/** Whose parents can open something in the app. */
export const WITH_ACCOUNT = {
  guardians: { some: { guardian: { userLink: { isNot: null } } } },
} satisfies Prisma.StudentWhereInput;

/** The teacher's own class and subject, and an evaluation of its section. */
async function checkValues(p: Teacher, v: ExamValues) {
  const [assignment, sequence] = await Promise.all([
    prisma.staffAssignment.findFirst({
      where: {
        staffId: p.staffId,
        classId: v.classId,
        subjectId: v.subjectId,
        class: {
          establishmentId: p.establishmentId,
          schoolYear: { isCurrent: true },
        },
      },
      select: { class: { select: { sectionId: true, schoolYearId: true } } },
    }),
    v.sequenceId
      ? prisma.sequence.findUnique({
          where: { id: v.sequenceId },
          select: { term: { select: { sectionId: true, schoolYearId: true } } },
        })
      : null,
  ]);
  if (!assignment) return false;
  return (
    !v.sequenceId ||
    (sequence?.term.sectionId === assignment.class.sectionId &&
      sequence.term.schoolYearId === assignment.class.schoolYearId)
  );
}

const contentOf = (v: ExamValues) => ({
  title: v.title,
  classId: v.classId,
  subjectId: v.subjectId,
  sequenceId: v.sequenceId,
  heldOn: new Date(v.heldOn),
});

export async function createExam(
  p: Teacher,
  v: ExamValues
): Promise<{ id: string } | Refused> {
  if (!(await checkValues(p, v))) return { error: "invalid" };
  return prisma.exam.create({
    data: {
      ...contentOf(v),
      establishmentId: p.establishmentId,
      staffId: p.staffId,
    },
    select: { id: true },
  });
}

/** Once sent, only its title changes: the parents of that class have it, with
 *  the grades of that evaluation. */
export async function updateExam(
  p: Teacher,
  id: string,
  v: ExamValues
): Promise<{ ok: true } | Refused> {
  const exam = await prisma.exam.findFirst({
    where: mine(p, id),
    select: { sentAt: true },
  });
  if (!exam) return { error: "gone" };
  if (!exam.sentAt && !(await checkValues(p, v))) return { error: "invalid" };
  // Sent meanwhile from another device: nothing changes.
  const { count } = await prisma.exam.updateMany({
    where: { ...mine(p, id), sentAt: exam.sentAt },
    data: exam.sentAt ? { title: v.title } : contentOf(v),
  });
  return count ? { ok: true } : { error: "failed" };
}

/** Two pages arriving together must not take the same place. */
async function lock(db: Prisma.TransactionClient, p: Teacher, id: string) {
  const rows = await db.$queryRaw<unknown[]>`
    SELECT 1 FROM "Exam"
    WHERE "id" = ${id} AND "staffId" = ${p.staffId}
    FOR UPDATE`;
  return rows.length > 0;
}

/** Receives one page, put after the others of its part. The same one sent again
 *  replaces it where it is. */
export async function addExamPage(
  p: Teacher,
  examId: string,
  page: { id: string; part: ExamPart; width: number; height: number },
  data: Uint8Array<ArrayBuffer>
): Promise<{ ok: true } | Refused> {
  if (!matchesType(data, "image/jpeg")) return { error: "file_type" };
  if (data.length > MAX_PAGE_BYTES) return { error: "file_size" };
  const full = await noRoom(p.staffId, data.length);
  if (full) return { error: full };
  return prisma.$transaction(async (db) => {
    if (!(await lock(db, p, examId))) return { error: "gone" as const };
    const before = await db.examPage.findUnique({ where: { id: page.id } });
    if (before && before.examId !== examId) return { error: "invalid" as const };
    if (!before && (await db.examPage.count({ where: { examId } })) >= MAX_EXAM_PAGES) {
      return { error: "too_many_pages" as const };
    }
    const fileId = await storeFile(db, {
      establishmentId: p.establishmentId,
      mime: "image/jpeg",
      data,
    });
    const { width, height } = page;
    const content = { width, height, size: data.length, fileId };
    if (before) {
      await db.examPage.update({ where: { id: page.id }, data: content });
      await db.storedFile.delete({ where: { id: before.fileId } });
    } else {
      const last = await db.examPage.aggregate({
        where: { examId, part: page.part },
        _max: { position: true },
      });
      await db.examPage.create({
        data: {
          ...content,
          id: page.id,
          part: page.part,
          examId,
          position: (last._max.position ?? 0) + 1,
        },
      });
    }
    return { ok: true as const };
  });
}

export async function removeExamPage(
  p: Teacher,
  examId: string,
  pageId: string
): Promise<{ ok: true } | Refused> {
  return prisma.$transaction(async (db) => {
    if (!(await lock(db, p, examId))) return { error: "gone" as const };
    const page = await db.examPage.findFirst({ where: { id: pageId, examId } });
    if (page) {
      await db.examPage.delete({ where: { id: pageId } });
      await db.storedFile.delete({ where: { id: page.fileId } });
    }
    return { ok: true as const };
  });
}

/** Puts the pages of one part in this order; those left out come after. */
export async function orderExamPages(
  p: Teacher,
  examId: string,
  part: ExamPart,
  ids: string[]
): Promise<{ ok: true } | Refused> {
  return prisma.$transaction(async (db) => {
    if (!(await lock(db, p, examId))) return { error: "gone" as const };
    const pages = await db.examPage.findMany({
      where: { examId, part },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    const place = (id: string) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
    const sorted = [...pages].sort((a, b) => place(a.id) - place(b.id));
    for (const [i, { id }] of sorted.entries()) {
      await db.examPage.update({ where: { id }, data: { position: i + 1 } });
    }
    return { ok: true as const };
  });
}

export type SendingProblem = "too_early" | "nothing_to_send" | "no_parent";

/**
 * Lets the parents of the class see what the teacher chose. Once it is sent, the
 * same thing changes what they see, without telling them again: `first` says
 * which of the two it was.
 */
export async function sendExam(
  p: Teacher,
  id: string,
  v: SendingValues
): Promise<{ ok: true; first: boolean } | Refused | { error: SendingProblem }> {
  return prisma.$transaction(async (db) => {
    if (!(await lock(db, p, id))) return { error: "gone" as const };
    const exam = await db.exam.findUniqueOrThrow({
      where: { id },
      select: {
        sentAt: true,
        heldOn: true,
        classId: true,
        sequenceId: true,
        pages: { select: { part: true } },
      },
    });
    // Hidden until the day of the evaluation, whatever is pressed.
    if (exam.heldOn.toISOString().slice(0, 10) > schoolToday()) {
      return { error: "too_early" as const };
    }
    const paper = exam.pages.some((x) => x.part === "paper");
    const correction = exam.pages.some((x) => x.part !== "paper");
    const something =
      (v.sendPaper && paper) ||
      (v.sendCorrection && correction) ||
      (v.sendGrades && !!exam.sequenceId);
    if (!something) return { error: "nothing_to_send" as const };

    const content = {
      advice: v.advice || null,
      sendPaper: v.sendPaper,
      sendCorrection: v.sendCorrection,
      sendGrades: v.sendGrades,
    };
    if (exam.sentAt) {
      await db.exam.update({ where: { id }, data: content });
      return { ok: true as const, first: false };
    }
    const inClass = {
      enrollments: { some: { classId: exam.classId, ...IN_CLASS } },
    } satisfies Prisma.StudentWhereInput;
    if ((await db.student.count({ where: { ...inClass, ...WITH_ACCOUNT } })) === 0) {
      return { error: "no_parent" as const };
    }
    // The whole class: an account made later opens it too.
    const pupils = await db.student.findMany({ where: inClass, select: { id: true } });
    await db.examFamily.createMany({
      data: pupils.map((s) => ({ examId: id, studentId: s.id })),
    });
    await db.exam.update({ where: { id }, data: { ...content, sentAt: new Date() } });
    return { ok: true as const, first: true };
  });
}

/** A parent opened an exam about their child: only the first time counts. */
export async function noteReading(
  profile: SessionProfile,
  examId: string,
  studentId: string
) {
  if (profile.role !== "parent") return;
  const children = await getPortalStudents(profile);
  if (!children.some((c) => c.id === studentId)) return;
  await prisma.examFamily.updateMany({
    where: { examId, studentId, readAt: null, exam: { sentAt: { not: null } } },
    data: { readAt: new Date() },
  });
}

/** The pages this person may open: a teacher's own and, once sent, what the
 *  teacher chose to show the parents. */
export async function examPageScope(
  profile: SessionProfile
): Promise<Prisma.ExamPageWhereInput | null> {
  if (ownsBriefcase(profile)) {
    return {
      exam: { staffId: profile.staffId, establishmentId: profile.establishmentId },
    };
  }
  if (profile.role !== "parent") return null;
  const children = (await getPortalStudents(profile)).map((s) => s.id);
  const sent = {
    establishmentId: profile.establishmentId,
    sentAt: { not: null },
    families: { some: { studentId: { in: children } } },
  } satisfies Prisma.ExamWhereInput;
  return {
    OR: [
      { part: "paper", exam: { ...sent, sendPaper: true } },
      { part: { not: "paper" }, exam: { ...sent, sendCorrection: true } },
    ],
  };
}
