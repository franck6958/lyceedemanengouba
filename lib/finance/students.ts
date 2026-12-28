import "server-only";
import {
  computeArrears,
  computeOverdueAmounts,
  computeStudentBalances,
  getInstallmentPlans,
} from "@/lib/fees";
import { prisma } from "@/lib/prisma";
import { REMINDERS } from "./reminders";

type Year = { id: string; startDate: Date };

const byName = [{ lastName: "asc" }, { firstName: "asc" }] as const;

const inClass = (year: Year) => ({
  where: { schoolYearId: year.id },
  select: { class: { select: { id: true, name: true } } },
  take: 1,
});

/** Every student with what they owe this year and carry over, by name. */
export async function getStudentRows(establishmentId: string, year: Year) {
  const [students, overdue, arrears] = await Promise.all([
    prisma.student.findMany({
      where: { establishmentId },
      select: {
        id: true,
        matricule: true,
        firstName: true,
        lastName: true,
        enrollments: inClass(year),
      },
      orderBy: [...byName],
    }),
    computeOverdueAmounts(year.id),
    computeArrears(establishmentId, year),
  ]);
  const balances = await computeStudentBalances(
    students.map((s) => s.id),
    year.id
  );
  return students.map((s) => {
    const { totalDue, totalPaid, balance } = balances.get(s.id)!;
    return {
      id: s.id,
      name: `${s.lastName} ${s.firstName}`,
      matricule: s.matricule,
      class: s.enrollments[0]?.class ?? null,
      totalDue,
      totalPaid,
      balance,
      overdue: overdue.get(s.id) ?? 0,
      arrears: arrears.get(s.id)?.total ?? 0,
    };
  });
}

export type FeeTotals = ReturnType<typeof feeTotals>;

/** The year's fees added up. Former students are among the rows but are not
 *  expected to pay this year. */
export function feeTotals(rows: Awaited<ReturnType<typeof getStudentRows>>) {
  const enrolled = rows.filter((r) => r.class);
  const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);
  const late = enrolled.filter((r) => r.overdue > 0);
  return {
    due: sum(enrolled.map((r) => r.totalDue)),
    paid: sum(enrolled.map((r) => r.totalPaid)),
    left: sum(enrolled.map((r) => Math.max(0, r.balance))),
    late: late.length,
    lateAmount: sum(late.map((r) => r.overdue)),
    settled: enrolled.filter((r) => r.totalDue > 0 && r.balance + r.arrears <= 0)
      .length,
    enrolled: enrolled.length,
  };
}

/** The same for the current school year; null when there is none. */
export async function getFeeTotals(establishmentId: string) {
  const year = await prisma.schoolYear.findFirst({
    where: { establishmentId, isCurrent: true },
    select: { id: true, startDate: true },
  });
  return year && feeTotals(await getStudentRows(establishmentId, year));
}

/** Installments of different students are the same one when they have the same
 *  name and date. */
const keyOf = (i: { label: string; dueDate: Date }) =>
  `${i.dueDate.toISOString().slice(0, 10)} ${i.label}`;

/** Those who owe something: how much, since when, and the last reminder. */
export async function getUnpaid(establishmentId: string, year: Year) {
  const [rows, plans, reminders, contacts] = await Promise.all([
    getStudentRows(establishmentId, year),
    getInstallmentPlans(year.id),
    prisma.auditLog.groupBy({
      by: ["entityId"],
      where: { establishmentId, ...REMINDERS },
      _max: { createdAt: true },
    }),
    prisma.studentGuardian.findMany({
      where: {
        student: { establishmentId },
        guardian: { OR: [{ phone: { not: null } }, { email: { not: null } }] },
      },
      select: { studentId: true },
    }),
  ]);
  const lastReminder = new Map(reminders.map((r) => [r.entityId, r._max.createdAt]));
  const reachable = new Set(contacts.map((c) => c.studentId));
  const installments = new Map<string, { key: string; label: string; dueDate: Date }>();
  const owing = rows
    .filter((r) => r.balance + r.arrears > 0)
    .map(({ totalDue, totalPaid, ...r }) => {
      const open = (plans.get(r.id)?.rows ?? []).filter((i) => i.remaining > 0);
      for (const i of open) {
        const key = keyOf(i);
        installments.set(key, { key, label: i.label, dueDate: i.dueDate });
      }
      return {
        ...r,
        totalDue,
        totalPaid,
        /** As in the message to the parents. */
        late: Math.max(0, r.overdue + r.arrears),
        open: open.map((i) => ({ key: keyOf(i), remaining: i.remaining })),
        lastReminder: lastReminder.get(r.id) ?? null,
        reachable: reachable.has(r.id),
      };
    });
  return {
    rows: owing,
    installments: [...installments.values()].sort((a, b) => (a.key < b.key ? -1 : 1)),
  };
}
export type UnpaidRow = Awaited<ReturnType<typeof getUnpaid>>["rows"][number];

/** The last reminders sent, newest first. */
export async function getReminderHistory(establishmentId: string, take: number) {
  const entries = await prisma.auditLog.findMany({
    where: { establishmentId, ...REMINDERS },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      createdAt: true,
      actorLabel: true,
      entityId: true,
      metadata: true,
    },
  });
  const students = await prisma.student.findMany({
    where: { id: { in: entries.flatMap((e) => e.entityId ?? []) } },
    select: { id: true, firstName: true, lastName: true },
  });
  const names = new Map(students.map((s) => [s.id, `${s.lastName} ${s.firstName}`]));
  return entries.map((e) => {
    const { overdue, sent } = e.metadata as { overdue?: number; sent?: number };
    return {
      id: e.id,
      at: e.createdAt,
      studentId: names.has(e.entityId ?? "") ? e.entityId : null,
      student: names.get(e.entityId ?? "") ?? "—",
      by: e.actorLabel?.replace(/ \(\w+\)$/, "") ?? null,
      amount: overdue ?? 0,
      /** Null for those sent before it was kept. */
      sent: sent ?? null,
    };
  });
}
