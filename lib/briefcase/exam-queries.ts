import "server-only";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { ExamPart, Prisma } from "@/lib/generated/prisma/client";
import { localName, periodName } from "@/lib/names";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { WITH_ACCOUNT } from "./exam-service";
import { MIN_FOR_AVERAGE } from "./rules";
import type {
  ExamCard,
  ExamDetail,
  ExamOptions,
  FamilyExam,
  FamilyExamCard,
  ExamPages,
} from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const names = { nameFr: true, nameEn: true } as const;
export const examPageSrc = (fileId: string) => `/api/briefcase/exams/pages/${fileId}`;

const count = <T>(list: T[], test: (item: T) => boolean) => list.filter(test).length;

const teacherSelect = {
  id: true,
  title: true,
  heldOn: true,
  sentAt: true,
  classId: true,
  subjectId: true,
  sequenceId: true,
  class: { select: { name: true, schoolYear: { select: { isCurrent: true } } } },
  subject: { select: names },
  pages: { select: { part: true } },
  families: { where: { student: WITH_ACCOUNT }, select: { readAt: true } },
} satisfies Prisma.ExamSelect;
type Row = Prisma.ExamGetPayload<{ select: typeof teacherSelect }>;

/** The grades of the pupils still in the class, whatever the exam. */
const gradesOf = (e: { classId: string; subjectId: string; sequenceId: string | null }) =>
  ({
    classId: e.classId,
    subjectId: e.subjectId,
    sequenceId: e.sequenceId ?? "",
    student: { enrollments: { some: { classId: e.classId, ...IN_CLASS } } },
  }) satisfies Prisma.GradeWhereInput;

const toCard = (e: Row, grades: number, locale: string): ExamCard => ({
  id: e.id,
  title: e.title,
  subject: localName(e.subject, locale),
  className: e.class.name,
  heldOn: iso(e.heldOn),
  state: e.sentAt ? "sent" : iso(e.heldOn) > schoolToday() ? "coming" : "to_send",
  parts: {
    paper: count(e.pages, (p) => p.part === "paper"),
    correction: count(e.pages, (p) => p.part === "correction"),
    marking: count(e.pages, (p) => p.part === "marking"),
  },
  graded: !!e.sequenceId,
  grades,
  families: e.families.length,
  read: count(e.families, (f) => !!f.readAt),
});

/** The teacher's exams, the latest first. */
export async function getExams(staffId: string, locale: string): Promise<ExamCard[]> {
  const exams = await prisma.exam.findMany({
    where: { staffId },
    select: teacherSelect,
    orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }],
  });
  return Promise.all(
    exams.map(async (e) =>
      toCard(
        e,
        // Only those about to be sent say how many grades are in.
        e.sequenceId && !e.sentAt ? await prisma.grade.count({ where: gradesOf(e) }) : 0,
        locale
      )
    )
  );
}

/** The classes, subjects and evaluations an exam can be filed under. */
export async function getExamOptions(staffId: string, locale: string): Promise<ExamOptions> {
  const assignments = await prisma.staffAssignment.findMany({
    where: { staffId, class: { schoolYear: { isCurrent: true } } },
    select: {
      subject: { select: { id: true, ...names } },
      class: { select: { id: true, name: true, sectionId: true, schoolYearId: true } },
    },
    orderBy: [{ class: { name: "asc" } }],
  });
  const terms = await prisma.term.findMany({
    where: {
      schoolYearId: { in: assignments.map((a) => a.class.schoolYearId) },
      sectionId: { in: assignments.map((a) => a.class.sectionId) },
    },
    select: {
      sectionId: true,
      sequences: { select: { id: true, name: true }, orderBy: { order: "asc" } },
    },
    orderBy: { order: "asc" },
  });
  return assignments.map((a) => ({
    classId: a.class.id,
    subjectId: a.subject.id,
    className: a.class.name,
    subject: localName(a.subject, locale),
    sequences: terms
      .filter((term) => term.sectionId === a.class.sectionId)
      .flatMap((term) => term.sequences)
      .map((s) => ({ id: s.id, name: periodName(s.name, locale) })),
  }));
}

const pagesOf = (
  pages: { id: string; part: ExamPart; fileId: string; width: number; height: number }[]
): ExamPages => {
  const of = (part: ExamPart) =>
    pages
      .filter((p) => p.part === part)
      .map(({ id, fileId, width, height }) => ({ id, src: examPageSrc(fileId), width, height }));
  return { paper: of("paper"), correction: of("correction"), marking: of("marking") };
};
const pageSelect = {
  select: { id: true, part: true, fileId: true, width: true, height: true },
  orderBy: { position: "asc" },
} satisfies Prisma.Exam$pagesArgs;

/** One exam, for its teacher. */
export async function getExam(
  staffId: string,
  id: string,
  locale: string
): Promise<ExamDetail | null> {
  const exam = await prisma.exam.findFirst({
    where: { id, staffId },
    select: {
      ...teacherSelect,
      pages: pageSelect,
      advice: true,
      sendPaper: true,
      sendCorrection: true,
      sendGrades: true,
      families: {
        select: {
          readAt: true,
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              guardians: {
                where: { guardian: { userLink: { isNot: null } } },
                select: { guardianId: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { student: { lastName: "asc" } },
      },
    },
  });
  if (!exam) return null;
  const inClass = {
    enrollments: { some: { classId: exam.classId, ...IN_CLASS } },
  } satisfies Prisma.StudentWhereInput;
  const [grades, pupils, reachable] = await Promise.all([
    prisma.grade.aggregate({ where: gradesOf(exam), _count: true, _avg: { score: true } }),
    prisma.student.count({ where: inClass }),
    prisma.student.count({ where: { ...inClass, ...WITH_ACCOUNT } }),
  ]);
  const readers = exam.families.map(({ readAt, student }) => ({
    id: student.id,
    name: `${student.lastName} ${student.firstName}`,
    readAt: readAt?.toISOString() ?? null,
    account: student.guardians.length > 0,
  }));
  return {
    ...toCard(
      { ...exam, families: exam.families.filter((f) => f.student.guardians.length > 0) },
      grades._count,
      locale
    ),
    values: {
      title: exam.title,
      classId: exam.classId,
      subjectId: exam.subjectId,
      sequenceId: exam.sequenceId,
      heldOn: iso(exam.heldOn),
    },
    pages: pagesOf(exam.pages),
    sending: {
      advice: exam.advice ?? "",
      sendPaper: exam.sendPaper,
      sendCorrection: exam.sendCorrection,
      sendGrades: exam.sendGrades,
    },
    average: grades._avg.score === null ? null : Number(grades._avg.score),
    pupils,
    reachable,
    readers,
  };
}

/** What the parents of one pupil were sent, latest first. */
export async function getFamilyExams(
  studentId: string,
  locale: string
): Promise<FamilyExamCard[]> {
  const exams = await prisma.exam.findMany({
    where: { sentAt: { not: null }, families: { some: { studentId } } },
    select: {
      id: true,
      title: true,
      heldOn: true,
      subject: { select: names },
      families: { where: { studentId }, select: { readAt: true } },
    },
    orderBy: [{ sentAt: "desc" }],
    take: 200,
  });
  return exams.map((e) => ({
    id: e.id,
    title: e.title,
    subject: localName(e.subject, locale),
    heldOn: iso(e.heldOn),
    read: !!e.families[0]?.readAt,
  }));
}

/** One exam as the parents of one pupil see it: their child's grades, never
 *  those of another. The caller has checked that the pupil is their child. */
export async function getFamilyExam(
  studentId: string,
  id: string,
  locale: string
): Promise<FamilyExam | null> {
  const exam = await prisma.exam.findFirst({
    where: { id, sentAt: { not: null }, families: { some: { studentId } } },
    select: {
      id: true,
      title: true,
      heldOn: true,
      advice: true,
      sendPaper: true,
      sendCorrection: true,
      sendGrades: true,
      classId: true,
      subjectId: true,
      sequenceId: true,
      subject: { select: names },
      staff: {
        select: { firstName: true, lastName: true, userLink: { select: { id: true } } },
      },
      class: { select: { schoolYearId: true } },
      sequence: { select: { order: true, term: { select: { order: true } } } },
      pages: pageSelect,
    },
  });
  if (!exam) return null;
  const { sequence } = exam;
  const pages = pagesOf(exam.pages);
  let result: FamilyExam["result"] = null;
  if (exam.sendGrades && sequence) {
    const [own, all] = await Promise.all([
      prisma.grade.findMany({
        where: {
          studentId,
          subjectId: exam.subjectId,
          sequence: { term: { schoolYearId: exam.class.schoolYearId } },
        },
        select: {
          score: true,
          sequence: {
            select: { id: true, name: true, order: true, term: { select: { order: true } } },
          },
        },
      }),
      prisma.grade.aggregate({ where: gradesOf(exam), _count: true, _avg: { score: true } }),
    ]);
    const rank = (s: { order: number; term: { order: number } }) =>
      s.term.order * 1000 + s.order;
    // Up to this evaluation: the ones after it have their own page.
    const points = own
      .filter((g) => rank(g.sequence) <= rank(sequence))
      .sort((a, b) => rank(a.sequence) - rank(b.sequence))
      .map((g) => ({
        id: g.sequence.id,
        name: periodName(g.sequence.name, locale),
        score: Number(g.score),
      }));
    const mark = points.find((g) => g.id === exam.sequenceId);
    result = {
      score: mark?.score ?? null,
      average:
        all._count >= MIN_FOR_AVERAGE && all._avg.score !== null
          ? Number(all._avg.score)
          : null,
      points: mark ? points : [],
    };
  }
  return {
    id: exam.id,
    title: exam.title,
    subject: localName(exam.subject, locale),
    heldOn: iso(exam.heldOn),
    teacher: {
      name: `${exam.staff.lastName} ${exam.staff.firstName}`,
      userId: exam.staff.userLink?.id ?? null,
    },
    advice: exam.advice,
    paper: exam.sendPaper ? pages.paper : [],
    correction: exam.sendCorrection ? [...pages.correction, ...pages.marking] : [],
    marking: exam.sendCorrection && pages.marking.length > 0,
    result,
  };
}

/** The parent's own child, or null: what every page of a parent starts with. */
export async function getSentExamFor(
  profile: SessionProfile,
  children: { id: string }[],
  requested: unknown,
  id: string,
  locale: string
) {
  if (profile.role !== "parent") return null;
  const wanted = children.filter((c) => typeof requested !== "string" || c.id === requested);
  for (const child of wanted) {
    const exam = await getFamilyExam(child.id, id, locale);
    if (exam) return { exam, studentId: child.id };
  }
  return null;
}
