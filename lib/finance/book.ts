import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { accountOf } from "./methods";

// The cash book: everything that moved money, whatever the table it is in. The
// balances are always worked out from the entries, never stored.

export type Balances = { cash: number; bank: number };
type Db = Pick<
  Prisma.TransactionClient,
  "payment" | "expense" | "cashMovement" | "cashClosing"
>;

/**
 * What there is in the cash box and at the bank, according to the entries of
 * the days asked for (all of them without a condition). A difference found when
 * closing a day counts from that day on: what was counted is what there is.
 */
export async function getBalances(
  establishmentId: string,
  day?: Prisma.DateTimeFilter,
  db: Db = prisma
): Promise<Balances> {
  const [payments, expenses, movements, closings] = await Promise.all([
    db.payment.groupBy({
      by: ["method"],
      where: { establishmentId, cashDay: day },
      _sum: { amount: true },
    }),
    db.expense.groupBy({
      by: ["method"],
      where: { establishmentId, status: "validated", cashDay: day },
      _sum: { amount: true },
    }),
    db.cashMovement.aggregate({
      where: { establishmentId, day },
      _sum: { cash: true, bank: true },
    }),
    db.cashClosing.aggregate({
      where: { establishmentId, day },
      _sum: { countedCash: true, expectedCash: true },
    }),
  ]);
  const balances: Balances = {
    cash:
      (movements._sum.cash ?? 0) +
      (closings._sum.countedCash ?? 0) -
      (closings._sum.expectedCash ?? 0),
    bank: movements._sum.bank ?? 0,
  };
  for (const p of payments) balances[accountOf(p.method)] += p._sum.amount ?? 0;
  for (const e of expenses) balances[accountOf(e.method)] -= e._sum.amount ?? 0;
  return balances;
}

/** Both days included, as "2026-12-28". */
export type Period = { from: string; to: string };
const within = ({ from, to }: Period) => ({ gte: new Date(from), lte: new Date(to) });

export type LineKind =
  | "payment"
  | "paymentCancelled"
  | "expense"
  | "expenseCancelled"
  | "deposit"
  | "withdrawal"
  | "adjustment"
  | "gap";

export type BookLine = {
  id: string;
  day: Date;
  number: string | null;
  kind: LineKind;
  /** Whom or what it is about. */
  text: string;
  /** Means of payment; null when it is not a payment nor an expense. */
  method: string | null;
  /** What it adds to each side, below zero when it takes away. */
  cash: number;
  bank: number;
  /** What there is once it is written. */
  after: Balances;
};

/** Every entry of a period in the order of the book, with the balances. */
export async function getJournal(establishmentId: string, period: Period) {
  const day = within(period);
  const [opening, payments, expenses, movements, closings] = await Promise.all([
    getBalances(establishmentId, { lt: day.gte }),
    prisma.payment.findMany({
      where: { establishmentId, cashDay: day },
      select: {
        id: true,
        cashDay: true,
        paidAt: true,
        receiptNumber: true,
        amount: true,
        method: true,
        reference: true,
        reverses: { select: { receiptNumber: true } },
        student: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.expense.findMany({
      where: { establishmentId, status: "validated", cashDay: day },
      select: {
        id: true,
        cashDay: true,
        createdAt: true,
        decidedAt: true,
        number: true,
        amount: true,
        method: true,
        reference: true,
        beneficiary: true,
        reason: true,
        reverses: { select: { number: true } },
      },
    }),
    prisma.cashMovement.findMany({ where: { establishmentId, day } }),
    prisma.cashClosing.findMany({ where: { establishmentId, day } }),
  ]);

  const text = (...parts: (string | null | undefined)[]) =>
    parts.filter(Boolean).join(" · ");
  const on = (method: string, amount: number): Balances => ({
    cash: 0,
    bank: 0,
    [accountOf(method)]: amount,
  });
  type Entry = Omit<BookLine, "after"> & { at: Date };
  const entries: Entry[] = [
    ...payments.map((p) => ({
      id: p.id,
      day: p.cashDay,
      at: p.paidAt,
      number: p.receiptNumber,
      kind: p.reverses ? ("paymentCancelled" as const) : ("payment" as const),
      text: text(
        p.reverses?.receiptNumber,
        `${p.student.lastName} ${p.student.firstName}`,
        p.reference
      ),
      method: p.method,
      ...on(p.method, p.amount),
    })),
    ...expenses.map((e) => ({
      id: e.id,
      day: e.cashDay!,
      at: e.decidedAt ?? e.createdAt,
      number: e.number,
      kind: e.reverses ? ("expenseCancelled" as const) : ("expense" as const),
      text: text(e.reverses?.number, e.beneficiary, e.reason, e.reference),
      method: e.method,
      ...on(e.method, -e.amount),
    })),
    ...movements.map((m) => ({
      id: m.id,
      day: m.day,
      at: m.createdAt,
      number: m.number,
      kind: m.kind as LineKind,
      text: text(m.reason, m.reference),
      method: null,
      cash: m.cash,
      bank: m.bank,
    })),
    ...closings
      .filter((c) => c.countedCash !== c.expectedCash)
      .map((c) => ({
        id: c.id,
        day: c.day,
        at: c.createdAt,
        number: null,
        kind: "gap" as const,
        text: c.note ?? "",
        method: null,
        cash: c.countedCash - c.expectedCash,
        bank: 0,
      })),
  ];
  // The day is closed after its last entry, even when it is counted later.
  const last = (e: Entry) => Number(e.kind === "gap");
  entries.sort(
    (a, b) =>
      a.day.getTime() - b.day.getTime() ||
      last(a) - last(b) ||
      a.at.getTime() - b.at.getTime() ||
      (a.number ?? "").localeCompare(b.number ?? "")
  );

  const now = { ...opening };
  const lines = entries.map(({ at: _, ...line }): BookLine => {
    now.cash += line.cash;
    now.bank += line.bank;
    return { ...line, after: { ...now } };
  });
  return { opening, lines, closing: now };
}

const add = (map: Map<string, number>, key: string, amount: number) =>
  map.set(key, (map.get(key) ?? 0) + amount);
const sum = (map: Map<string, number>) =>
  [...map.values()].reduce((total, amount) => total + amount, 0);
/** Cancelled altogether: nothing to show. */
const shown = (map: Map<string, number>) =>
  [...map].filter(([, amount]) => amount !== 0).sort((a, b) => b[1] - a[1]);

/** What came in and went out over a period, and how it leads from the balances
 *  of its first morning to those of its last evening. */
export async function getReport(establishmentId: string, period: Period) {
  const day = within(period);
  const [opening, closing, payments, expenses, movements, closings, years] =
    await Promise.all([
      getBalances(establishmentId, { lt: day.gte }),
      getBalances(establishmentId, { lte: day.lte }),
      prisma.payment.groupBy({
        by: ["cashDay", "method", "schoolYearId"],
        where: { establishmentId, cashDay: day },
        _sum: { amount: true },
      }),
      prisma.expense.groupBy({
        by: ["cashDay", "category"],
        where: { establishmentId, status: "validated", cashDay: day },
        _sum: { amount: true },
      }),
      prisma.cashMovement.aggregate({
        where: { establishmentId, day, kind: "adjustment" },
        _sum: { cash: true, bank: true },
      }),
      prisma.cashClosing.aggregate({
        where: { establishmentId, day },
        _sum: { countedCash: true, expectedCash: true },
      }),
      prisma.schoolYear.findMany({
        where: { establishmentId },
        select: { id: true, label: true },
      }),
    ]);

  const byMethod = new Map<string, number>();
  const byYear = new Map<string, number>();
  const byCategory = new Map<string, number>();
  const monthsIn = new Map<string, number>();
  const monthsOut = new Map<string, number>();
  const monthOf = (date: Date) => date.toISOString().slice(0, 7);
  const label = new Map(years.map((y) => [y.id, y.label]));
  for (const p of payments) {
    const amount = p._sum.amount ?? 0;
    add(byMethod, p.method, amount);
    add(byYear, label.get(p.schoolYearId)!, amount);
    add(monthsIn, monthOf(p.cashDay), amount);
  }
  for (const e of expenses) {
    const amount = e._sum.amount ?? 0;
    add(byCategory, e.category, amount);
    add(monthsOut, monthOf(e.cashDay!), amount);
  }
  return {
    opening,
    closing,
    received: sum(byMethod),
    spent: sum(byCategory),
    byMethod: shown(byMethod),
    /** The school year the payments were for: arrears show here. */
    byYear: shown(byYear).sort(([a], [b]) => b.localeCompare(a)),
    byCategory: shown(byCategory),
    months: [...new Set([...monthsIn.keys(), ...monthsOut.keys()])]
      .sort()
      .map((month) => ({
        month,
        received: monthsIn.get(month) ?? 0,
        spent: monthsOut.get(month) ?? 0,
      })),
    /** Balances set right by the administration. */
    adjusted: (movements._sum.cash ?? 0) + (movements._sum.bank ?? 0),
    /** Differences found when closing the days. */
    gaps: (closings._sum.countedCash ?? 0) - (closings._sum.expectedCash ?? 0),
  };
}
export type Report = Awaited<ReturnType<typeof getReport>>;
