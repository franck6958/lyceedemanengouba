import "server-only";
import { schoolToday } from "@/lib/attendance";
import { computeArrears, computeStudentBalances } from "@/lib/fees";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** What came in and went out today, this month and for the current school year,
 *  and what the students enrolled this year still owe. */
export async function getFinanceSummary(establishmentId: string) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, label: true, startDate: true },
  });
  if (!year) return null;
  const today = schoolToday();
  const collected = async (where: Prisma.PaymentWhereInput) => {
    const [sum, count] = await Promise.all([
      prisma.payment.aggregate({
        where: { ...where, establishmentId },
        _sum: { amount: true },
      }),
      // Those still standing, not the cancelled ones.
      prisma.payment.count({
        where: { ...where, establishmentId, reversesId: null, reversedBy: null },
      }),
    ]);
    return { amount: sum._sum.amount ?? 0, count };
  };
  const spent = async (where: Prisma.ExpenseWhereInput) => {
    const { _sum } = await prisma.expense.aggregate({
      where: { ...where, establishmentId, status: "validated" },
      _sum: { amount: true },
    });
    return _sum.amount ?? 0;
  };
  const thisDay = { cashDay: new Date(today) };
  const thisMonth = {
    cashDay: { gte: new Date(`${today.slice(0, 7)}-01`), lte: new Date(today) },
  };
  const [
    onDay,
    inMonth,
    inYear,
    spentOnDay,
    spentInMonth,
    spentInYear,
    arrears,
    enrollments,
  ] = await Promise.all([
    collected(thisDay),
    collected(thisMonth),
    collected({ schoolYearId: year.id }),
    spent(thisDay),
    spent(thisMonth),
    spent({ schoolYearId: year.id }),
    computeArrears(establishmentId, year),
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
    /** Validated expenses, cancellations taken off. */
    spent: { today: spentOnDay, month: spentInMonth, total: spentInYear },
    /** Of the school year: what came in for it, less what went out. */
    balance: inYear.amount - spentInYear,
    due: balances.reduce((sum, b) => sum + b.totalDue, 0),
    // A student who paid too much does not make up for another's debt.
    left: balances.reduce((sum, b) => sum + Math.max(0, b.balance), 0),
    /** Owed for the years before, former students included. */
    arrears: [...arrears.values()].reduce((sum, a) => sum + Math.max(0, a.total), 0),
  };
}
