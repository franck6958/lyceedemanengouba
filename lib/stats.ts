import "server-only";
import { IN_FORCE } from "@/lib/fees";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";

export type ClassPassRate = {
  classId: string;
  className: string;
  sectionId: string;
  studentCount: number;
  gradedCount: number;
  passRate: number | null;
};

export type SubjectPassRate = {
  subjectId: string;
  nameFr: string;
  nameEn: string;
  gradedCount: number;
  passRate: number | null;
};

export type SectionPassRate = {
  code: string;
  nameFr: string;
  nameEn: string;
  studentCount: number;
  passRate: number | null;
};

type PassCount = { id: string; graded: number; passing: number };

/**
 * Students with grades, and those whose mean score is passing (>= 10/20), per
 * class and per subject. Counted by the database: a school year holds some
 * 100,000 grades, far too many to bring here on every visit.
 *
 * The classes are given as an array rather than with IN: it lets the index on
 * "Grade" be used, which is several times faster.
 */
async function countPassing(schoolYearId: string) {
  const [byClass, bySubject] = await Promise.all([
    prisma.$queryRaw<PassCount[]>`
      SELECT s.id, COUNT(*)::int AS graded,
             (COUNT(*) FILTER (WHERE s.total >= 10 * s.n))::int AS passing
      FROM (
        SELECT "classId" AS id, "studentId", SUM(score) AS total, COUNT(*) AS n
        FROM "Grade"
        WHERE "classId" = ANY(ARRAY(
          SELECT id FROM "Class" WHERE "schoolYearId" = ${schoolYearId}
        ))
        GROUP BY "classId", "studentId"
      ) s
      JOIN "Enrollment" e
        ON e."studentId" = s."studentId" AND e."classId" = s.id
       AND e.status IN ('active', 'repeating')
      GROUP BY s.id
    `,
    prisma.$queryRaw<PassCount[]>`
      SELECT s.id, COUNT(*)::int AS graded,
             (COUNT(*) FILTER (WHERE s.total >= 10 * s.n))::int AS passing
      FROM (
        SELECT "subjectId" AS id, SUM(score) AS total, COUNT(*) AS n
        FROM "Grade"
        WHERE "classId" = ANY(ARRAY(
          SELECT id FROM "Class" WHERE "schoolYearId" = ${schoolYearId}
        ))
        GROUP BY "subjectId", "studentId"
      ) s
      GROUP BY s.id
    `,
  ]);
  const byId = (rows: PassCount[]) => new Map(rows.map((r) => [r.id, r]));
  return { byClass: byId(byClass), bySubject: byId(bySubject) };
}

function passRateOf(count: PassCount | undefined) {
  const graded = count?.graded ?? 0;
  return {
    graded,
    passRate: count && graded > 0 ? (count.passing / graded) * 100 : null,
  };
}

export async function computeEstablishmentStats(establishmentId: string) {
  const [studentCount, staffCount, currentYear] = await Promise.all([
    prisma.student.count({ where: { establishmentId } }),
    prisma.staff.count({ where: { establishmentId } }),
    prisma.schoolYear.findFirst({ where: { establishmentId, isCurrent: true } }),
  ]);

  if (!currentYear) {
    return {
      studentCount,
      staffCount,
      hasCurrentYear: false as const,
      classStats: [] as ClassPassRate[],
      subjectStats: [] as SubjectPassRate[],
      sectionStats: [] as SectionPassRate[],
      overallPassRate: null as number | null,
      absenceJustificationRate: null as number | null,
      feeCollectionRate: null as number | null,
      feesDue: 0,
      feesPaid: 0,
    };
  }

  const inYear = { class: { schoolYearId: currentYear.id } };
  const [
    classes,
    sections,
    subjects,
    passing,
    totalAbsences,
    justifiedAbsences,
    feeSchedules,
    paymentSum,
    activeEnrollments,
    reductions,
  ] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      select: {
        id: true,
        name: true,
        sectionId: true,
        _count: { select: { enrollments: { where: IN_CLASS } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.section.findMany({
      where: { establishmentId },
      orderBy: { code: "asc" },
    }),
    prisma.subject.findMany({
      where: { establishmentId },
      select: { id: true, nameFr: true, nameEn: true },
    }),
    countPassing(currentYear.id),
    prisma.absence.count({ where: inYear }),
    prisma.absence.count({ where: { ...inYear, justified: true } }),
    prisma.feeSchedule.findMany({ where: { schoolYearId: currentYear.id } }),
    prisma.payment.aggregate({
      where: { schoolYearId: currentYear.id },
      _sum: { amount: true },
    }),
    prisma.enrollment.groupBy({
      by: ["classId"],
      where: { schoolYearId: currentYear.id, ...IN_CLASS },
      _count: true,
    }),
    prisma.feeAdjustment.aggregate({
      where: {
        schoolYearId: currentYear.id,
        ...IN_FORCE,
        student: {
          enrollments: { some: { schoolYearId: currentYear.id, ...IN_CLASS } },
        },
      },
      _sum: { amount: true },
    }),
  ]);

  // Per-class.
  const classStats: ClassPassRate[] = classes.map((c) => {
    const { graded, passRate } = passRateOf(passing.byClass.get(c.id));
    return {
      classId: c.id,
      className: c.name,
      sectionId: c.sectionId,
      studentCount: c._count.enrollments,
      gradedCount: graded,
      passRate,
    };
  });

  const gradedClasses = classStats.filter(
    (c): c is ClassPassRate & { passRate: number } => c.passRate !== null
  );
  const overallPassRate =
    gradedClasses.length > 0
      ? gradedClasses.reduce((s, c) => s + c.passRate * c.gradedCount, 0) /
        gradedClasses.reduce((s, c) => s + c.gradedCount, 0)
      : null;

  // Per-subject.
  const subjectStats: SubjectPassRate[] = subjects
    .filter((subject) => passing.bySubject.has(subject.id))
    .map((subject) => {
      const { graded, passRate } = passRateOf(
        passing.bySubject.get(subject.id)
      );
      return {
        subjectId: subject.id,
        nameFr: subject.nameFr,
        nameEn: subject.nameEn,
        gradedCount: graded,
        passRate,
      };
    })
    .sort((a, b) => a.nameFr.localeCompare(b.nameFr));

  // Per-section (aggregate of its classes).
  const sectionStats: SectionPassRate[] = sections.map((sec) => {
    const secClasses = classStats.filter((c) => c.sectionId === sec.id);
    const studentCount = secClasses.reduce((s, c) => s + c.studentCount, 0);
    const gradedSum = secClasses.reduce(
      (s, c) => s + (c.passRate !== null ? c.gradedCount : 0),
      0
    );
    const passingSum = secClasses.reduce(
      (s, c) => s + (c.passRate !== null ? (c.passRate / 100) * c.gradedCount : 0),
      0
    );
    return {
      code: sec.code,
      nameFr: sec.nameFr,
      nameEn: sec.nameEn,
      studentCount,
      passRate: gradedSum > 0 ? (passingSum / gradedSum) * 100 : null,
    };
  });

  const absenceJustificationRate =
    totalAbsences > 0 ? (justifiedAbsences / totalAbsences) * 100 : null;

  const globalFeeSum = feeSchedules
    .filter((f) => !f.classId)
    .reduce((sum, f) => sum + f.amount, 0);
  const perClassFeeSum = new Map<string, number>();
  for (const f of feeSchedules) {
    if (f.classId) {
      perClassFeeSum.set(
        f.classId,
        (perClassFeeSum.get(f.classId) ?? 0) + f.amount
      );
    }
  }
  const totalFees = activeEnrollments.reduce(
    (sum, e) =>
      sum + e._count * (globalFeeSum + (perClassFeeSum.get(e.classId) ?? 0)),
    0
  );
  const totalDue = Math.max(0, totalFees - (reductions._sum.amount ?? 0));
  const totalPaid = paymentSum._sum.amount ?? 0;
  const feeCollectionRate = totalDue > 0 ? (totalPaid / totalDue) * 100 : null;

  return {
    studentCount,
    staffCount,
    hasCurrentYear: true as const,
    classStats,
    subjectStats,
    sectionStats,
    overallPassRate,
    absenceJustificationRate,
    feeCollectionRate,
    feesDue: totalDue,
    feesPaid: totalPaid,
  };
}
