import "server-only";
import { prisma } from "@/lib/prisma";

export type SubjectAverage = {
  subjectId: string;
  nameFr: string;
  nameEn: string;
  coefficient: number;
  average: number | null;
};

/** Per-subject term averages (mean of the term's sequence scores) and the
 * overall coefficient-weighted term average for one student in one class. */
export async function computeTermSubjectAverages(
  studentId: string,
  classId: string,
  termId: string
) {
  const [sequences, classSubjects] = await Promise.all([
    prisma.sequence.findMany({ where: { termId }, orderBy: { order: "asc" } }),
    prisma.classSubject.findMany({
      where: { classId },
      include: { subject: true },
      orderBy: { subject: { nameFr: "asc" } },
    }),
  ]);

  const grades = await prisma.grade.findMany({
    where: {
      studentId,
      classId,
      sequenceId: { in: sequences.map((s) => s.id) },
    },
  });

  const scoresBySubject = new Map<string, number[]>();
  for (const g of grades) {
    const arr = scoresBySubject.get(g.subjectId) ?? [];
    arr.push(Number(g.score));
    scoresBySubject.set(g.subjectId, arr);
  }

  let weightedSum = 0;
  let coefficientSum = 0;
  const subjects: SubjectAverage[] = classSubjects.map((cs) => {
    const scores = scoresBySubject.get(cs.subjectId) ?? [];
    const average =
      scores.length > 0
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : null;
    const coefficient = Number(cs.coefficient);
    if (average !== null) {
      weightedSum += average * coefficient;
      coefficientSum += coefficient;
    }
    return {
      subjectId: cs.subjectId,
      nameFr: cs.subject.nameFr,
      nameEn: cs.subject.nameEn,
      coefficient,
      average,
    };
  });

  const average = coefficientSum > 0 ? weightedSum / coefficientSum : null;
  return { subjects, average };
}

/** Ranks every actively enrolled student in a class by their term average. */
export async function computeTermRanking(classId: string, termId: string) {
  const enrollments = await prisma.enrollment.findMany({
    where: { classId, status: "active" },
  });

  const results = await Promise.all(
    enrollments.map(async (e) => {
      const { average } = await computeTermSubjectAverages(
        e.studentId,
        classId,
        termId
      );
      return { studentId: e.studentId, average };
    })
  );

  const ranked = results
    .filter((r): r is { studentId: string; average: number } => r.average !== null)
    .sort((a, b) => b.average - a.average);

  const rankByStudent = new Map(ranked.map((r, i) => [r.studentId, i + 1]));

  return results.map((r) => ({
    ...r,
    rank: rankByStudent.get(r.studentId) ?? null,
    classSize: enrollments.length,
  }));
}

export async function computeStudentTermReport(
  studentId: string,
  classId: string,
  termId: string
) {
  const [{ subjects, average }, ranking] = await Promise.all([
    computeTermSubjectAverages(studentId, classId, termId),
    computeTermRanking(classId, termId),
  ]);

  const own = ranking.find((r) => r.studentId === studentId);

  return {
    subjects,
    average,
    rank: own?.rank ?? null,
    classSize: own?.classSize ?? ranking.length,
  };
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

async function annualAverage(
  studentId: string,
  classId: string,
  terms: { id: string }[]
): Promise<number | null> {
  const termAverages = await Promise.all(
    terms.map((t) =>
      computeTermSubjectAverages(studentId, classId, t.id).then((r) => r.average)
    )
  );
  const values = termAverages.filter((v): v is number => v !== null);
  return values.length > 0
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}

/** Annual average alone; much cheaper than a report, which ranks the class. */
export async function computeStudentYearAverage(
  studentId: string,
  classId: string
): Promise<number | null> {
  return annualAverage(studentId, classId, await yearTerms(classId));
}

/** Annual average = mean of a student's non-empty term averages for the
 * school year & section of the given class, plus the class rank on that basis. */
export async function computeYearReports(
  studentIds: string[],
  classId: string
): Promise<Map<string, YearReport>> {
  const none: YearReport = { average: null, rank: null, classSize: 0 };
  const terms = await yearTerms(classId);
  if (terms.length === 0) return new Map(studentIds.map((id) => [id, none]));

  const enrollments = await prisma.enrollment.findMany({
    where: { classId, status: "active" },
  });

  const results = await Promise.all(
    enrollments.map(async (e) => ({
      studentId: e.studentId,
      average: await annualAverage(e.studentId, classId, terms),
    }))
  );

  const ranked = results
    .filter((r): r is { studentId: string; average: number } => r.average !== null)
    .sort((a, b) => b.average - a.average);
  const rankByStudent = new Map(ranked.map((r, i) => [r.studentId, i + 1]));

  return new Map(
    await Promise.all(
      studentIds.map(async (id): Promise<[string, YearReport]> => {
        // Compute the average directly for non-active students (e.g.
        // transferred), who still get a value even without a class rank.
        const own = results.find((r) => r.studentId === id);
        return [
          id,
          {
            average: own
              ? own.average
              : await annualAverage(id, classId, terms),
            rank: rankByStudent.get(id) ?? null,
            classSize: enrollments.length,
          },
        ];
      })
    )
  );
}

export async function computeStudentYearReport(
  studentId: string,
  classId: string
): Promise<YearReport> {
  return (await computeYearReports([studentId], classId)).get(studentId)!;
}
