import "server-only";
import { cache } from "react";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";

export type SubjectAverage = {
  subjectId: string;
  nameFr: string;
  nameEn: string;
  coefficient: number;
  average: number | null;
};

/**
 * Everything needed to work out averages in a class, in three queries however
 * many students and terms there are. Kept for the request: the term and the
 * annual reports of a page read the same grades.
 */
const loadGradebook = cache(async (classId: string, studentId?: string) => {
  const [classSubjects, enrollments, grades] = await Promise.all([
    prisma.classSubject.findMany({
      where: { classId },
      include: { subject: true },
      orderBy: { subject: { nameFr: "asc" } },
    }),
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      select: { studentId: true },
    }),
    prisma.grade.findMany({
      where: { classId, studentId },
      select: {
        studentId: true,
        subjectId: true,
        score: true,
        sequence: { select: { termId: true } },
      },
    }),
  ]);

  const scores = new Map<string, number[]>();
  for (const g of grades) {
    const key = `${g.studentId}|${g.sequence.termId}|${g.subjectId}`;
    const list = scores.get(key);
    if (list) list.push(Number(g.score));
    else scores.set(key, [Number(g.score)]);
  }
  return {
    subjects: classSubjects.map((cs) => ({
      subjectId: cs.subjectId,
      nameFr: cs.subject.nameFr,
      nameEn: cs.subject.nameEn,
      coefficient: Number(cs.coefficient),
    })),
    studentIds: enrollments.map((e) => e.studentId),
    scores,
  };
});

type Gradebook = Awaited<ReturnType<typeof loadGradebook>>;

/** Per-subject term averages (mean of the term's sequence scores) and the
 * overall coefficient-weighted term average for one student. */
function termAverages(book: Gradebook, studentId: string, termId: string) {
  let weightedSum = 0;
  let coefficientSum = 0;
  const subjects: SubjectAverage[] = book.subjects.map((subject) => {
    const scores =
      book.scores.get(`${studentId}|${termId}|${subject.subjectId}`) ?? [];
    const average =
      scores.length > 0
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : null;
    if (average !== null) {
      weightedSum += average * subject.coefficient;
      coefficientSum += subject.coefficient;
    }
    return { ...subject, average };
  });
  const average = coefficientSum > 0 ? weightedSum / coefficientSum : null;
  return { subjects, average };
}

function rankStudents(
  book: Gradebook,
  averageOf: (studentId: string) => number | null
) {
  const results = book.studentIds.map((studentId) => ({
    studentId,
    average: averageOf(studentId),
  }));
  const ranked = results
    .filter((r): r is { studentId: string; average: number } => r.average !== null)
    .sort((a, b) => b.average - a.average);
  const rankByStudent = new Map(ranked.map((r, i) => [r.studentId, i + 1]));
  return results.map((r) => ({
    ...r,
    rank: rankByStudent.get(r.studentId) ?? null,
    classSize: book.studentIds.length,
  }));
}

/** Ranks every actively enrolled student in a class by their term average. */
export async function computeTermRanking(classId: string, termId: string) {
  const book = await loadGradebook(classId);
  return rankStudents(book, (id) => termAverages(book, id, termId).average);
}

/** Term reports of several students of one class. */
export async function computeTermReports(
  studentIds: string[],
  classId: string,
  termId: string
) {
  const book = await loadGradebook(classId);
  const ranking = new Map(
    rankStudents(book, (id) => termAverages(book, id, termId).average).map(
      (r) => [r.studentId, r]
    )
  );
  return new Map(
    studentIds.map((id) => [
      id,
      {
        ...termAverages(book, id, termId),
        rank: ranking.get(id)?.rank ?? null,
        classSize: book.studentIds.length,
      },
    ])
  );
}

export async function computeStudentTermReport(
  studentId: string,
  classId: string,
  termId: string
) {
  return (await computeTermReports([studentId], classId, termId)).get(studentId)!;
}

export type YearReport = {
  average: number | null;
  rank: number | null;
  classSize: number;
};

async function yearTerms(classId: string) {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { schoolYearId: true, sectionId: true },
  });
  if (!cls) return [];
  return prisma.term.findMany({
    where: { schoolYearId: cls.schoolYearId, sectionId: cls.sectionId },
    orderBy: { order: "asc" },
  });
}

function annualAverage(
  book: Gradebook,
  studentId: string,
  terms: { id: string }[]
): number | null {
  const values = terms
    .map((t) => termAverages(book, studentId, t.id).average)
    .filter((v): v is number => v !== null);
  return values.length > 0
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}

/** Annual average alone: reads one student's grades, not the whole class. */
export async function computeStudentYearAverage(
  studentId: string,
  classId: string
): Promise<number | null> {
  const [terms, book] = await Promise.all([
    yearTerms(classId),
    loadGradebook(classId, studentId),
  ]);
  return annualAverage(book, studentId, terms);
}

/** Term averages of one student, by term: reads their grades only. */
export async function computeStudentTermAverages(
  studentId: string,
  classId: string,
  termIds: string[]
) {
  const book = await loadGradebook(classId, studentId);
  return new Map(
    termIds.map((termId) => [termId, termAverages(book, studentId, termId)])
  );
}

/** Annual average = mean of a student's non-empty term averages for the
 * school year & section of the given class, plus the class rank on that basis. */
export async function computeYearReports(
  studentIds: string[],
  classId: string
): Promise<Map<string, YearReport>> {
  const none: YearReport = { average: null, rank: null, classSize: 0 };
  const [terms, book] = await Promise.all([
    yearTerms(classId),
    loadGradebook(classId),
  ]);
  if (terms.length === 0) return new Map(studentIds.map((id) => [id, none]));

  const ranking = new Map(
    rankStudents(book, (id) => annualAverage(book, id, terms)).map((r) => [
      r.studentId,
      r,
    ])
  );
  return new Map(
    studentIds.map((id) => [
      id,
      {
        // Non-active students (e.g. transferred) still get a value, even
        // without a class rank.
        average: annualAverage(book, id, terms),
        rank: ranking.get(id)?.rank ?? null,
        classSize: book.studentIds.length,
      },
    ])
  );
}

export async function computeStudentYearReport(
  studentId: string,
  classId: string
): Promise<YearReport> {
  return (await computeYearReports([studentId], classId)).get(studentId)!;
}
