import "server-only";
import { schoolToday } from "@/lib/attendance";
import { computeStudentBalances } from "@/lib/fees";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** What came in today, this month and for the current school year, and what the
 *  students enrolled this year still owe. */
export async function getFinanceSummary(establishmentId: string) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, label: true },
  });
  if (!year) return null;
  const today = schoolToday();
  const collected = async (where: Prisma.PaymentWhereInput) => {
    const [sum, count, cancelled] = await Promise.all([
      prisma.payment.aggregate({
        where: { ...where, establishmentId },
        _sum: { amount: true },
      }),
      prisma.payment.count({
        where: { ...where, establishmentId, reversesId: null },
      }),
      prisma.payment.count({
        where: { ...where, establishmentId, reversesId: { not: null } },
      }),
    ]);
    return { amount: sum._sum.amount ?? 0, count: Math.max(0, count - cancelled) };
  };
  const [onDay, inMonth, inYear, enrollments] = await Promise.all([
    collected({ cashDay: new Date(today) }),
    collected({
      cashDay: { gte: new Date(`${today.slice(0, 7)}-01`), lte: new Date(today) },
    }),
    collected({ schoolYearId: year.id }),
    prisma.enrollment.findMany({
      where: { schoolYearId: year.id },
      select: { studentId: true },
    }),
  ]);
  const balances = [
    ...(
      await computeStudentBalances(
        enrollments.map((e) => e.studentId),
        year.id
      )
    ).values(),
  ];
  return {
    year: year.label,
    today: onDay,
    month: inMonth,
    total: inYear,
    due: balances.reduce((sum, b) => sum + b.totalDue, 0),
    // A student who paid too much does not make up for another's debt.
    left: balances.reduce((sum, b) => sum + Math.max(0, b.balance), 0),
  };
}
