import "server-only";
import { prisma } from "@/lib/prisma";

export type ClassPassRate = {
  classId: string;
  className: string;
  studentCount: number;
  gradedCount: number;
  passRate: number | null;
};

export async function computeEstablishmentStats(establishmentId: string) {
  const [studentCount, staffCount, currentYear] = await Promise.all([
    prisma.student.count({ where: { establishmentId } }),
    prisma.staff.count({ where: { establishmentId } }),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
    }),
  ]);

  if (!currentYear) {
    return {
      studentCount,
      staffCount,
      hasCurrentYear: false as const,
      classStats: [] as ClassPassRate[],
      overallPassRate: null as number | null,
      absenceJustificationRate: null as number | null,
      feeCollectionRate: null as number | null,
    };
  }

  const classes = await prisma.class.findMany({
    where: { schoolYearId: currentYear.id },
    include: { enrollments: { where: { status: "active" } } },
    orderBy: { name: "asc" },
  });

  const classStats: ClassPassRate[] = await Promise.all(
    classes.map(async (c) => {
      const studentIds = c.enrollments.map((e) => e.studentId);
      if (studentIds.length === 0) {
        return {
          classId: c.id,
          className: c.name,
          studentCount: 0,
          gradedCount: 0,
          passRate: null,
        };
      }

      const grades = await prisma.grade.findMany({
        where: { classId: c.id, studentId: { in: studentIds } },
      });

      const scoresByStudent = new Map<string, number[]>();
      for (const g of grades) {
        const arr = scoresByStudent.get(g.studentId) ?? [];
        arr.push(Number(g.score));
        scoresByStudent.set(g.studentId, arr);
      }

      let passing = 0;
      let graded = 0;
      for (const studentId of studentIds) {
        const scores = scoresByStudent.get(studentId);
        if (!scores || scores.length === 0) continue;
        graded += 1;
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        if (avg >= 10) passing += 1;
      }

      return {
        classId: c.id,
        className: c.name,
        studentCount: studentIds.length,
        gradedCount: graded,
        passRate: graded > 0 ? (passing / graded) * 100 : null,
      };
    })
  );

  const gradedClasses = classStats.filter(
    (c): c is ClassPassRate & { passRate: number } => c.passRate !== null
  );
  const overallPassRate =
    gradedClasses.length > 0
      ? gradedClasses.reduce((sum, c) => sum + c.passRate * c.gradedCount, 0) /
        gradedClasses.reduce((sum, c) => sum + c.gradedCount, 0)
      : null;

  const [totalAbsences, justifiedAbsences] = await Promise.all([
    prisma.absence.count({
      where: { class: { schoolYearId: currentYear.id } },
    }),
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
    overallPassRate,
    absenceJustificationRate,
    feeCollectionRate,
  };
}
