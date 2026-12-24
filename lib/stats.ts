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

type Total = { sum: number; count: number };

function addTo(totals: Map<string, Total>, studentId: string, grade: Total) {
  const total = totals.get(studentId);
  if (total) {
    total.sum += grade.sum;
    total.count += grade.count;
  } else {
    totals.set(studentId, { ...grade });
  }
}

/** Pass rate = share of students whose mean score (>= 10/20) is passing. */
function passRateOf(totals: Map<string, Total>) {
  const graded = totals.size;
  let passing = 0;
  for (const { sum, count } of totals.values()) {
    if (sum / count >= 10) passing += 1;
  }
  return { graded, passRate: graded > 0 ? (passing / graded) * 100 : null };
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
    gradeTotals,
    totalAbsences,
    justifiedAbsences,
    feeSchedules,
    paymentSum,
    activeEnrollments,
  ] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      include: {
        enrollments: {
          where: { status: "active" },
          select: { studentId: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.section.findMany({
      where: { establishmentId },
      orderBy: { code: "asc" },
    }),
    prisma.subject.findMany({
      where: { grades: { some: inYear } },
      select: { id: true, nameFr: true, nameEn: true },
    }),
    // One line per student and subject instead of every single grade.
    prisma.grade.groupBy({
      by: ["classId", "studentId", "subjectId"],
      where: inYear,
      _sum: { score: true },
      _count: { score: true },
    }),
    prisma.absence.count({ where: inYear }),
    prisma.absence.count({ where: { ...inYear, justified: true } }),
    prisma.feeSchedule.findMany({ where: { schoolYearId: currentYear.id } }),
    prisma.payment.aggregate({
      where: { schoolYearId: currentYear.id },
      _sum: { amount: true },
    }),
    prisma.enrollment.groupBy({
      by: ["classId"],
      where: { schoolYearId: currentYear.id, status: "active" },
      _count: true,
    }),
  ]);

  const activeByClass = new Map(
    classes.map((c) => [c.id, new Set(c.enrollments.map((e) => e.studentId))])
  );
  const totalsByClass = new Map<string, Map<string, Total>>(
    classes.map((c) => [c.id, new Map()])
  );
  const totalsBySubject = new Map<string, Map<string, Total>>(
    subjects.map((s) => [s.id, new Map()])
  );
  for (const g of gradeTotals) {
    const grade = { sum: Number(g._sum.score), count: g._count.score };
    if (activeByClass.get(g.classId)?.has(g.studentId)) {
      addTo(totalsByClass.get(g.classId)!, g.studentId, grade);
    }
    const subject = totalsBySubject.get(g.subjectId);
    if (subject) addTo(subject, g.studentId, grade);
  }

  // Per-class.
  const classStats: ClassPassRate[] = classes.map((c) => {
    const { graded, passRate } = passRateOf(totalsByClass.get(c.id)!);
    return {
      classId: c.id,
      className: c.name,
      sectionId: c.sectionId,
      studentCount: c.enrollments.length,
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
    .map((subject) => {
      const { graded, passRate } = passRateOf(totalsBySubject.get(subject.id)!);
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
  const totalDue = activeEnrollments.reduce(
    (sum, e) =>
      sum + e._count * (globalFeeSum + (perClassFeeSum.get(e.classId) ?? 0)),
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
    feesDue: totalDue,
    feesPaid: totalPaid,
  };
}
