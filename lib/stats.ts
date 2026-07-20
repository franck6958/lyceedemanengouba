import "server-only";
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

/** Pass rate = share of students whose mean score (>= 10/20) is passing. */
function passRateFromScores(scoresByStudent: Map<string, number[]>) {
  let passing = 0;
  let graded = 0;
  for (const scores of scoresByStudent.values()) {
    if (scores.length === 0) continue;
    graded += 1;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (avg >= 10) passing += 1;
  }
  return { graded, passing, passRate: graded > 0 ? (passing / graded) * 100 : null };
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
    };
  }

  const [classes, sections] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      include: { enrollments: { where: { status: "active" } } },
      orderBy: { name: "asc" },
    }),
    prisma.section.findMany({
      where: { establishmentId },
      orderBy: { code: "asc" },
    }),
  ]);
  const yearClassIds = classes.map((c) => c.id);

  const grades = await prisma.grade.findMany({
    where: { classId: { in: yearClassIds } },
    select: {
      subjectId: true,
      studentId: true,
      classId: true,
      score: true,
      subject: { select: { nameFr: true, nameEn: true } },
    },
  });

  // Per-class.
  const classStats: ClassPassRate[] = classes.map((c) => {
    const studentIds = new Set(c.enrollments.map((e) => e.studentId));
    const scoresByStudent = new Map<string, number[]>();
    for (const g of grades) {
      if (g.classId !== c.id || !studentIds.has(g.studentId)) continue;
      const arr = scoresByStudent.get(g.studentId) ?? [];
      arr.push(Number(g.score));
      scoresByStudent.set(g.studentId, arr);
    }
    const { graded, passRate } = passRateFromScores(scoresByStudent);
    return {
      classId: c.id,
      className: c.name,
      sectionId: c.sectionId,
      studentCount: studentIds.size,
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
  const bySubject = new Map<
    string,
    { nameFr: string; nameEn: string; scores: Map<string, number[]> }
  >();
  for (const g of grades) {
    let entry = bySubject.get(g.subjectId);
    if (!entry) {
      entry = {
        nameFr: g.subject.nameFr,
        nameEn: g.subject.nameEn,
        scores: new Map(),
      };
      bySubject.set(g.subjectId, entry);
    }
    const arr = entry.scores.get(g.studentId) ?? [];
    arr.push(Number(g.score));
    entry.scores.set(g.studentId, arr);
  }
  const subjectStats: SubjectPassRate[] = Array.from(bySubject.entries())
    .map(([subjectId, e]) => {
      const { graded, passRate } = passRateFromScores(e.scores);
      return {
        subjectId,
        nameFr: e.nameFr,
        nameEn: e.nameEn,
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

  const [totalAbsences, justifiedAbsences] = await Promise.all([
    prisma.absence.count({ where: { class: { schoolYearId: currentYear.id } } }),
    prisma.absence.count({
      where: { class: { schoolYearId: currentYear.id }, justified: true },
    }),
  ]);
  const absenceJustificationRate =
    totalAbsences > 0 ? (justifiedAbsences / totalAbsences) * 100 : null;

  const [feeSchedules, paymentSum, activeEnrollments] = await Promise.all([
    prisma.feeSchedule.findMany({ where: { schoolYearId: currentYear.id } }),
    prisma.payment.aggregate({
      where: { schoolYearId: currentYear.id },
      _sum: { amount: true },
    }),
    prisma.enrollment.findMany({
      where: { schoolYearId: currentYear.id, status: "active" },
    }),
  ]);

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
  const totalDue = activeEnrollments.reduce(
    (sum, e) => sum + globalFeeSum + (perClassFeeSum.get(e.classId) ?? 0),
    0
  );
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
  };
}
