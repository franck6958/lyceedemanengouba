import "server-only";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { computeTermRanking, computeYearReports } from "@/lib/grades";

export type ReportCardRow = {
  subjectId: string;
  nameFr: string;
  nameEn: string;
  /** One score per sequence of the term, in order. */
  scores: (number | null)[];
  average: number | null;
  coefficient: number;
  rank: number | null;
  teachers: string[];
  /** Their staff records, in the same order. */
  teacherIds: string[];
};

export type ReportCardGroup = {
  rows: ReportCardRow[];
  /** Weighted average of the group for each sequence of the term. */
  sequenceAverages: (number | null)[];
  average: number | null;
  coefficientTotal: number;
  pointsTotal: number;
};

type Weighted = { value: number | null; coefficient: number };

function mean(values: number[]): number | null {
  return values.length > 0
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}

/** Coefficient-weighted totals; subjects without a value are left out. */
function weigh(items: Weighted[]) {
  let points = 0;
  let coefficients = 0;
  for (const { value, coefficient } of items) {
    if (value === null) continue;
    points += value * coefficient;
    coefficients += coefficient;
  }
  return {
    points,
    coefficients,
    average: coefficients > 0 ? points / coefficients : null,
  };
}

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NATIONAL = /nationa/;
const LANGUAGES =
  /\b(langues?|francais|french|litteratures?|literature|orthographe|grammaire|composition|redaction|dictee|etude de texte|philosoph\w*|anglais|english|espagnol|spanish|allemand|german|latin|grec|italien|chinois|arabe)\b/;

/** Group 1 holds languages, literature and philosophy; group 2 the rest. */
function isGroupOne(name: string): boolean {
  const n = normalize(name);
  return !NATIONAL.test(n) && LANGUAGES.test(n);
}

/** Subject order of the official report card; other subjects come last. */
const SUBJECT_ORDER = [
  /^langue(?!.*nationa)|^francais|^french|orthographe|grammaire/,
  /litterature|literature|composition|redaction/,
  /philosoph/,
  /anglais|english/,
  /espagnol|spanish|allemand|german/,
  /culture nationale|national culture/,
  /langues? nationale|national language/,
  /travail manuel|manual labour/,
  /science|svt|physique|chimie|physics|chemistry|biology/,
  /^eps\b|^e\.p\.s|sport|physical education/,
  /informatique|computer/,
  /^ecm\b|civique|citizenship/,
  /geograph/,
  /histoire|history/,
  /math/,
];

function subjectPosition(name: string): number {
  const n = normalize(name);
  const index = SUBJECT_ORDER.findIndex((pattern) => pattern.test(n));
  return index === -1 ? SUBJECT_ORDER.length : index;
}

/** Everything the report cards print about results, for students of one class.
 *  The class data is loaded once, however many students are asked for. */
export async function computeReportCards(
  studentIds: string[],
  cls: { id: string; schoolYearId: string; sectionId: string },
  termId: string
) {
  const [terms, classSubjects, assignments, enrollments, ranking] =
    await Promise.all([
      prisma.term.findMany({
        where: { schoolYearId: cls.schoolYearId, sectionId: cls.sectionId },
        orderBy: { order: "asc" },
        include: { sequences: { orderBy: { order: "asc" } } },
      }),
      prisma.classSubject.findMany({
        where: { classId: cls.id },
        include: { subject: true },
        orderBy: { subject: { nameFr: "asc" } },
      }),
      prisma.staffAssignment.findMany({
        where: { classId: cls.id },
        include: { staff: { select: { firstName: true, lastName: true } } },
      }),
      prisma.enrollment.findMany({
        where: { classId: cls.id, ...IN_CLASS },
        select: { studentId: true },
      }),
      // Same source as the portal, so both always show the same rank.
      computeTermRanking(cls.id, termId),
    ]);

  const termIndex = terms.findIndex((t) => t.id === termId);
  if (termIndex === -1) return null;
  const term = terms[termIndex];

  const grades = await prisma.grade.findMany({
    where: {
      classId: cls.id,
      sequenceId: { in: terms.flatMap((t) => t.sequences.map((s) => s.id)) },
    },
    select: { studentId: true, subjectId: true, sequenceId: true, score: true },
  });
  const scores = new Map(
    grades.map((g) => [
      `${g.studentId}|${g.subjectId}|${g.sequenceId}`,
      Number(g.score),
    ])
  );
  const scoreOf = (sid: string, subjectId: string, sequenceId: string) =>
    scores.get(`${sid}|${subjectId}|${sequenceId}`) ?? null;

  const subjectAverage = (
    sid: string,
    subjectId: string,
    sequences: { id: string }[]
  ) =>
    mean(
      sequences
        .map((s) => scoreOf(sid, subjectId, s.id))
        .filter((v): v is number => v !== null)
    );
  const overall = (sid: string, sequences: { id: string }[]) =>
    weigh(
      classSubjects.map((cs) => ({
        value: subjectAverage(sid, cs.subjectId, sequences),
        coefficient: Number(cs.coefficient),
      }))
    );

  const classAverages = enrollments
    .map((e) => overall(e.studentId, term.sequences).average)
    .filter((v): v is number => v !== null);

  // A re-printed report card must not reveal results of later terms.
  const upToNow = terms.slice(0, termIndex + 1);
  const isLastTerm = terms.length > 1 && termIndex === terms.length - 1;
  const annual = isLastTerm
    ? await computeYearReports(studentIds, cls.id)
    : null;

  const build = (studentId: string) => {
    const own = ranking.find((r) => r.studentId === studentId);

    const rows: ReportCardRow[] = classSubjects.map((cs) => {
      const average = subjectAverage(studentId, cs.subjectId, term.sequences);
      // Equal averages share the same rank.
      const better = enrollments.filter((e) => {
        const other = subjectAverage(e.studentId, cs.subjectId, term.sequences);
        return other !== null && average !== null && other > average;
      }).length;
      return {
        subjectId: cs.subjectId,
        nameFr: cs.subject.nameFr,
        nameEn: cs.subject.nameEn,
        scores: term.sequences.map((s) =>
          scoreOf(studentId, cs.subjectId, s.id)
        ),
        average,
        coefficient: Number(cs.coefficient),
        rank: average !== null ? better + 1 : null,
        teachers: assignments
          .filter((a) => a.subjectId === cs.subjectId)
          .map((a) => `${a.staff.lastName} ${a.staff.firstName}`),
        teacherIds: assignments
          .filter((a) => a.subjectId === cs.subjectId)
          .map((a) => a.staffId),
      };
    });

    // Stable sort: subjects at the same position stay in alphabetical order.
    rows.sort((a, b) => subjectPosition(a.nameFr) - subjectPosition(b.nameFr));

    const toGroup = (groupRows: ReportCardRow[]): ReportCardGroup => {
      const totals = weigh(
        groupRows.map((r) => ({ value: r.average, coefficient: r.coefficient }))
      );
      return {
        rows: groupRows,
        sequenceAverages: term.sequences.map(
          (_, i) =>
            weigh(
              groupRows.map((r) => ({
                value: r.scores[i],
                coefficient: r.coefficient,
              }))
            ).average
        ),
        average: totals.average,
        coefficientTotal: totals.coefficients,
        pointsTotal: totals.points,
      };
    };

    const totals = overall(studentId, term.sequences);

    return {
      termName: term.name,
      /** Place of this term in the year, from 0. */
      termIndex,
      isLastTerm,
      sequences: term.sequences.map((s) => ({ id: s.id })),
      /** Sequences are numbered across the year: term 2 starts at SEQ 3. */
      sequenceOffset: terms
        .slice(0, termIndex)
        .reduce((n, t) => n + t.sequences.length, 0),
      groups: [
        toGroup(rows.filter((r) => isGroupOne(r.nameFr))),
        toGroup(rows.filter((r) => !isGroupOne(r.nameFr))),
      ].filter((g) => g.rows.length > 0),
      pointsTotal: totals.points,
      coefficientTotal: totals.coefficients,
      average: totals.average,
      rank: own?.rank ?? null,
      classSize: own?.classSize ?? ranking.length,
      classAverage: mean(classAverages),
      passCount: classAverages.filter((a) => a >= 10).length,
      best: classAverages.length > 0 ? Math.max(...classAverages) : null,
      lowest: classAverages.length > 0 ? Math.min(...classAverages) : null,
      sequenceRecap: terms.flatMap((t) =>
        t.sequences.map((s) =>
          upToNow.includes(t) ? overall(studentId, [s]).average : null
        )
      ),
      termRecap: terms.map((t) =>
        upToNow.includes(t) ? overall(studentId, t.sequences).average : null
      ),
      annual: annual?.get(studentId) ?? null,
    };
  };

  return new Map(studentIds.map((id) => [id, build(id)]));
}

type ReportCards = NonNullable<Awaited<ReturnType<typeof computeReportCards>>>;
export type ReportCardData = ReportCards extends Map<string, infer T> ? T : never;
