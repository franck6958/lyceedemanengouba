import "server-only";
import { schoolToday } from "@/lib/attendance";
import { planRows } from "@/lib/finance/plan";
import { prisma } from "@/lib/prisma";

export type { InstallmentRow } from "@/lib/finance/plan";

export type Totals = {
  /** The fees of the class, before discounts and exemptions. */
  fees: number;
  reductions: number;
  totalDue: number;
  totalPaid: number;
  /** Below zero when more was paid than is due. */
  balance: number;
};

const NOTHING: Totals = {
  fees: 0,
  reductions: 0,
  totalDue: 0,
  totalPaid: 0,
  balance: 0,
};

/** Withdrawn discounts and exemptions stay on record but no longer count. */
export const IN_FORCE = { withdrawnAt: null };

/**
 * What each student owes and has paid for one year: the only place where it is
 * worked out. The fees are those of all classes and of the student's own; a
 * student who is not enrolled that year owes nothing. Cancelled payments weigh
 * nothing, since the row that cancels one has the opposite amount.
 */
async function yearTotals(schoolYearId: string, studentId?: string) {
  const [enrollments, schedules, payments, adjustments] = await Promise.all([
    prisma.enrollment.findMany({
      where: { schoolYearId, studentId },
      select: { studentId: true, classId: true },
    }),
    prisma.feeSchedule.findMany({
      where: { schoolYearId },
      select: { classId: true, amount: true },
    }),
    prisma.payment.groupBy({
      by: ["studentId"],
      where: { schoolYearId, studentId },
      _sum: { amount: true },
    }),
    prisma.feeAdjustment.groupBy({
      by: ["studentId"],
      where: { schoolYearId, studentId, ...IN_FORCE },
      _sum: { amount: true },
    }),
  ]);
  const amounts = (rows: { studentId: string; _sum: { amount: number | null } }[]) =>
    new Map(rows.map((r) => [r.studentId, r._sum.amount ?? 0]));
  const paid = amounts(payments);
  const reduced = amounts(adjustments);
  const classOf = new Map(enrollments.map((e) => [e.studentId, e.classId]));

  let shared = 0;
  const byClass = new Map<string, number>();
  for (const s of schedules) {
    if (s.classId === null) shared += s.amount;
    else byClass.set(s.classId, (byClass.get(s.classId) ?? 0) + s.amount);
  }

  return new Map(
    [...new Set([...classOf.keys(), ...paid.keys()])].map((id): [string, Totals] => {
      const classId = classOf.get(id);
      const fees = classId ? shared + (byClass.get(classId) ?? 0) : 0;
      // Never more than the fees, should these be lowered afterwards.
      const reductions = Math.min(fees, reduced.get(id) ?? 0);
      const totalDue = fees - reductions;
      const totalPaid = paid.get(id) ?? 0;
      return [
        id,
        { fees, reductions, totalDue, totalPaid, balance: totalDue - totalPaid },
      ];
    })
  );
}

export async function computeStudentBalance(
  studentId: string,
  schoolYearId: string
) {
  const [totals, enrollment, schedules] = await Promise.all([
    yearTotals(schoolYearId, studentId),
    prisma.enrollment.findFirst({
      where: { studentId, schoolYearId },
      select: { classId: true },
    }),
    prisma.feeSchedule.findMany({
      where: { schoolYearId },
      orderBy: { category: "asc" },
    }),
  ]);
  return {
    ...(totals.get(studentId) ?? NOTHING),
    schedules: enrollment
      ? schedules.filter((s) => !s.classId || s.classId === enrollment.classId)
      : [],
  };
}

/** Totals of many students at once, with a fixed number of queries. */
export async function computeStudentBalances(
  studentIds: string[],
  schoolYearId: string
) {
  const totals = await yearTotals(schoolYearId);
  return new Map(studentIds.map((id) => [id, totals.get(id) ?? NOTHING]));
}

export type Arrears = {
  /** Years that are not settled, oldest first; below zero when overpaid. */
  years: { id: string; label: string; balance: number }[];
  /** An overpaid year makes up for another one. */
  total: number;
};

/**
 * What is carried over from the years before the current one. Worked out from
 * the entries of those years each time, so that a late payment or a
 * cancellation shows at once.
 */
export async function computeArrears(
  establishmentId: string,
  current: { startDate: Date },
  studentId?: string
) {
  const years = await prisma.schoolYear.findMany({
    where: { establishmentId, startDate: { lt: current.startDate } },
    select: { id: true, label: true },
    orderBy: { startDate: "asc" },
  });
  const all = await Promise.all(years.map((y) => yearTotals(y.id, studentId)));
  const arrears = new Map<string, Arrears>();
  years.forEach(({ id, label }, n) => {
    for (const [student, { balance }] of all[n]) {
      if (balance === 0) continue;
      const own = arrears.get(student) ?? { years: [], total: 0 };
      own.years.push({ id, label, balance });
      own.total += balance;
      arrears.set(student, own);
    }
  });
  return arrears;
}

/** Every student's installments for a year, with what is left of each. */
export async function getInstallmentPlans(
  schoolYearId: string,
  studentId?: string
) {
  const where = { schoolYearId, studentId };
  const [installments, payments, adjustments] = await Promise.all([
    prisma.feeInstallment.findMany({
      where,
      select: { id: true, studentId: true, label: true, amount: true, dueDate: true },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.payment.groupBy({ by: ["studentId"], where, _sum: { amount: true } }),
    prisma.feeAdjustment.groupBy({
      by: ["studentId"],
      where: { ...where, ...IN_FORCE },
      _sum: { amount: true },
    }),
  ]);
  const paid = new Map(payments.map((p) => [p.studentId, p._sum.amount ?? 0]));
  const reduced = new Map(adjustments.map((a) => [a.studentId, a._sum.amount ?? 0]));
  const byStudent = new Map<string, Omit<(typeof installments)[number], "studentId">[]>();
  for (const { studentId: id, ...row } of installments) {
    const own = byStudent.get(id);
    if (own) own.push(row);
    else byStudent.set(id, [row]);
  }
  const today = new Date(schoolToday());
  return new Map(
    [...byStudent].map(([id, rows]) => [
      id,
      planRows(rows, paid.get(id) ?? 0, reduced.get(id) ?? 0, today),
    ])
  );
}

/** What each student is late on; those who are not late are left out. */
export async function computeOverdueAmounts(schoolYearId: string) {
  const plans = await getInstallmentPlans(schoolYearId);
  return new Map(
    [...plans]
      .filter(([, plan]) => plan.overdueAmount > 0)
      .map(([id, plan]) => [id, plan.overdueAmount])
  );
}

/** Installments (échéancier) of one student. */
export async function getStudentInstallments(
  studentId: string,
  schoolYearId: string
) {
  const plans = await getInstallmentPlans(schoolYearId, studentId);
  return plans.get(studentId) ?? { rows: [], overdueAmount: 0 };
}
