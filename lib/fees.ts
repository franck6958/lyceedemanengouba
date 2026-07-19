import "server-only";
import { prisma } from "@/lib/prisma";

export async function computeStudentBalance(
  studentId: string,
  schoolYearId: string
) {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, schoolYearId },
  });

  const [schedules, payments] = await Promise.all([
    prisma.feeSchedule.findMany({
      where: {
        schoolYearId,
        OR: [{ classId: null }, { classId: enrollment?.classId }],
      },
    }),
    prisma.payment.findMany({
      where: { studentId, schoolYearId },
      orderBy: { paidAt: "desc" },
    }),
  ]);

  const totalDue = schedules.reduce((sum, s) => sum + s.amount, 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);

  return {
    totalDue,
    totalPaid,
    balance: totalDue - totalPaid,
    schedules,
    payments,
  };
}
