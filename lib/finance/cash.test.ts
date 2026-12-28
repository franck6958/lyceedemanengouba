/*
 * The cash book: balances, transfers, closings, journal and report:
 * npm run test:db. Refuses to run anywhere but on a "_test" database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";
import { getBalances, getJournal, getReport } from "./book";
import { decideCancellation, requestCancellation } from "./cancellations";
import { closeDay, getCashState, recordTransfer, setBalances } from "./cash";
import { recordExpense, setExpenseThreshold } from "./expenses";
import { recordPayment } from "./payments";
import { monthPeriod, readPeriod } from "./period";
import { getFinanceSummary, recoveryRate } from "./summary";

assertTestDatabase();

const DAY = 86_400_000;
const today = schoolToday();
const daysAgo = (n: number) =>
  new Date(new Date(today).getTime() - n * DAY).toISOString().slice(0, 10);
const YEAR = { from: "2020-01-01", to: "2090-12-31" };

let school: string;
let year: string;
let student: string;
let bursar: SessionProfile;
let principal: SessionProfile;

const pay = async (amount: number, method: "cash" | "bank" = "cash") => {
  const result = await recordPayment(bursar, {
    payment: {
      student_id: student, school_year_id: year, amount, method,
      reference: method === "cash" ? undefined : "R1",
    },
    request_key: randomUUID(), again: true,
  });
  assert.ok("payment" in result && result.payment, JSON.stringify(result));
  return result.payment.id;
};
const spend = async (amount: number) => {
  const result = await recordExpense(
    bursar,
    {
      expense: { category: "transport", beneficiary: "Taxi", reason: "Course", amount, method: "cash" },
      request_key: randomUUID(), again: true,
    },
    { name: "a.pdf", mime: "application/pdf", data: new Uint8Array(Buffer.from("%PDF")) }
  );
  assert.ok("expense" in result, JSON.stringify(result));
};
const move = (kind: "deposit" | "withdrawal", amount: number, key: string = randomUUID()) =>
  recordTransfer(bursar, { kind, amount, reason: "Dépôt de fin de semaine", reference: "B-12", request_key: key });
const close = (day: string, counted: number, expected: number, note?: string) =>
  closeDay(bursar, { day, counted, expected, note });
const set = (cash: number, bank: number, seen: { cash: number; bank: number }, by = principal) =>
  setBalances(by, {
    cash, bank, seen_cash: seen.cash, seen_bank: seen.bank,
    reason: "Solde de départ", request_key: randomUUID(),
  });

before(async () => {
  await emptyTestDatabase();
  school = (await prisma.establishment.create({ data: { name: "Lycée test" } })).id;
  year = (
    await prisma.schoolYear.create({
      data: {
        establishmentId: school, label: "2026-2027", isCurrent: true,
        startDate: new Date("2026-09-01"), endDate: new Date("2027-07-15"),
      },
    })
  ).id;
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  });
  const klass = await prisma.class.create({
    data: { establishmentId: school, sectionId: section.id, schoolYearId: year, name: "3e A", level: "3e" },
  });
  await prisma.feeSchedule.create({
    data: { establishmentId: school, schoolYearId: year, category: "Frais", amount: 400_000 },
  });
  student = (
    await prisma.student.create({
      data: {
        establishmentId: school, matricule: "M1", firstName: "Paul", lastName: "NGONO",
        enrollments: { create: { classId: klass.id, schoolYearId: year } },
      },
    })
  ).id;
  const person = async (role: UserRole): Promise<SessionProfile> => {
    const user = await prisma.user.create({
      data: { establishmentId: school, role, email: `${role}@example.test`, passwordHash: "x" },
    });
    return {
      id: user.id, email: user.email, establishmentId: school, role, sectionScope: null,
      staffId: null, studentId: null, guardianId: null, preferredLocale: "fr",
    };
  };
  bursar = await person("intendant");
  principal = await person("direction");
  await setExpenseThreshold(principal, 1_000_000);
  // An evening that nobody closed.
  await prisma.payment.create({
    data: {
      establishmentId: school, studentId: student, schoolYearId: year, amount: 40_000,
      method: "cash", receiptNumber: "OLD-1", cashDay: new Date(daysAgo(3)),
      paidAt: new Date(`${daysAgo(3)}T10:00:00Z`), recordedByName: "TEST",
    },
  });
});
after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("a forgotten evening can be closed while nothing has moved since", async () => {
  assert.deepEqual((await getCashState(school)).days, [today, daysAgo(3)]);
  assert.deepEqual(await close(daysAgo(2), 40_000, 40_000), { error: "invalid" });
  assert.deepEqual(await close(daysAgo(3), 39_500, 40_000), { error: "note_needed" });
  assert.deepEqual(await close(daysAgo(3), 39_500, 41_000, "x"), { error: "changed" });
  assert.deepEqual(await close(daysAgo(3), 39_500, 40_000, "Monnaie perdue"), {
    success: true, gap: -500,
  });
  // What was counted is what there is: the difference does not come back.
  assert.deepEqual(await getBalances(school), { cash: 39_500, bank: 0 });
  assert.deepEqual((await getCashState(school)).days, [today]);
  assert.deepEqual(await close(daysAgo(3), 39_500, 39_500), { error: "invalid" });
});

test("a transfer moves money without making any, and never more than there is", async () => {
  await pay(10_000);
  await pay(25_000, "bank");
  assert.deepEqual(await getBalances(school), { cash: 49_500, bank: 25_000 });
  assert.deepEqual(await move("deposit", 49_501), { error: "not_enough", available: 49_500 });
  assert.deepEqual(await move("withdrawal", 25_001), { error: "not_enough", available: 25_000 });
  const key = randomUUID();
  const sent = await Promise.all(Array.from({ length: 5 }, () => move("deposit", 30_000, key)));
  assert.equal(new Set(sent.map((r) => JSON.stringify(r))).size, 1);
  assert.deepEqual(await getBalances(school), { cash: 19_500, bank: 55_000 });
  // Two at once cannot both take the same money.
  const race = await Promise.all([move("deposit", 15_000), move("deposit", 15_000)]);
  assert.equal(race.filter((r) => "success" in r).length, 1);
  assert.deepEqual(await getBalances(school), { cash: 4_500, bank: 70_000 });
  const { spent, total } = (await getFinanceSummary(school))!;
  assert.deepEqual([spent.total, total.amount], [0, 75_000]);
});

test("the administration sets the balances; the bursar cannot, even by the database", async () => {
  const now = await getBalances(school);
  assert.deepEqual(await set(1, 1, { ...now, cash: 0 }), { error: "changed" });
  assert.deepEqual(await set(now.cash, now.bank, now), { error: "same" });
  assert.deepEqual(await set(100_000, 500_000, now, bursar), { error: "finance_needs_approval" });
  assert.ok("success" in (await set(100_000, 500_000, now)));
  assert.deepEqual(await getBalances(school), { cash: 100_000, bank: 500_000 });
});

test("a movement can be neither changed, deleted nor made up", async () => {
  const m = await prisma.cashMovement.findFirstOrThrow();
  const refused = (work: Promise<unknown>, code: string) =>
    assert.rejects(work, (e) => JSON.stringify(e, Object.getOwnPropertyNames(e)).includes(code));
  await refused(prisma.cashMovement.update({ where: { id: m.id }, data: { cash: 1 } }), "finance_immutable");
  await refused(prisma.cashMovement.delete({ where: { id: m.id } }), "finance_immutable");
  const { id: _, ...data } = { ...m, number: "X", requestKey: null };
  await refused(prisma.cashMovement.create({ data: { ...data, kind: "deposit", cash: -5, bank: 6 } }), "amounts_check");
  await refused(prisma.cashMovement.create({ data: { ...data, kind: "gift", cash: 5, bank: 5 } }), "amounts_check");
  await refused(prisma.cashMovement.create({ data: { ...data, day: new Date(daysAgo(3)) } }), "finance_day_closed");
  await refused(
    prisma.cashClosing.create({
      data: {
        establishmentId: school, day: new Date(today), expectedCash: 5, countedCash: 4,
        expectedBank: 0, closedByName: "T",
      },
    }),
    "note_check"
  );
});

test("journal and report lead from the first balance to the last, cancellations included", async () => {
  await spend(12_000);
  const wrong = await pay(7_000);
  await requestCancellation(bursar, { payment_id: wrong, reason: "Mauvais élève" });
  const { id } = await prisma.cancellationRequest.findFirstOrThrow({ where: { paymentId: wrong } });
  assert.ok("success" in (await decideCancellation(principal, { request_id: id, accept: true })));

  const now = await getBalances(school);
  assert.deepEqual(now, { cash: 88_000, bank: 500_000 });
  const book = await getJournal(school, YEAR);
  assert.deepEqual(book.opening, { cash: 0, bank: 0 });
  assert.deepEqual(book.closing, now);
  assert.deepEqual(book.lines.at(-1)!.after, now);
  assert.deepEqual(
    book.lines.map((l) => l.kind),
    ["payment", "gap", "payment", "payment", "deposit", "deposit", "adjustment", "expense", "payment", "paymentCancelled"]
  );
  assert.match(book.lines.at(-1)!.text, /^REC-\d{4}-\d{6} · NGONO Paul$/);

  for (const period of [YEAR, { from: today, to: today }, { from: daysAgo(3), to: daysAgo(1) }]) {
    const r = await getReport(school, period);
    const total = (b: { cash: number; bank: number }) => b.cash + b.bank;
    assert.equal(
      total(r.opening) + r.received - r.spent + r.adjusted + r.gaps,
      total(r.closing),
      JSON.stringify(period)
    );
    const { opening, closing } = await getJournal(school, period);
    assert.deepEqual([r.opening, r.closing], [opening, closing]);
    assert.equal(r.months.reduce((n, m) => n + m.received - m.spent, 0), r.received - r.spent);
  }
  const all = await getReport(school, YEAR);
  assert.deepEqual([all.received, all.spent, all.gaps], [75_000, 12_000, -500]);
  assert.deepEqual(all.byMethod, [["cash", 50_000], ["bank", 25_000]]);
  assert.deepEqual(all.byYear, [["2026-2027", 75_000]]);
  assert.deepEqual(all.byCategory, [["transport", 12_000]]);
});

test("the share paid by a class follows its payments", async () => {
  const [c] = (await getFinanceSummary(school))!.classes;
  assert.deepEqual([c.name, c.students, c.due, c.left], ["3e A", 1, 400_000, 325_000]);
  assert.equal(recoveryRate(c), 0.1875);
  assert.equal(recoveryRate({ due: 0, left: 0 }), null);
});

test("closing at the same moment as other entries: one closing, and exact", async () => {
  const { cash } = await getBalances(school);
  const all = await Promise.all([
    close(today, cash, cash),
    close(today, cash, cash),
    move("withdrawal", 1_000),
  ]);
  const closed = all.slice(0, 2).filter((r) => "success" in r).length;
  if (closed === 0) {
    // The withdrawal came first: what was counted is out of date, and refused.
    assert.ok(all.slice(0, 2).every((r) => "error" in r && r.error === "changed"));
    assert.ok("success" in (await close(today, cash + 1_000, cash + 1_000)));
  } else assert.equal(closed, 1);
  assert.equal(await prisma.cashClosing.count({ where: { day: new Date(today) } }), 1);
  assert.deepEqual(await move("withdrawal", 1), { error: "finance_day_closed" });
  assert.deepEqual(await set(0, 0, await getBalances(school)), { error: "finance_day_closed" });
  assert.deepEqual((await getCashState(school)).days, []);
  assert.deepEqual(await close(today, 0, 0), { error: "finance_day_closed" });
});

test("periods that make no sense give this month", () => {
  const month = monthPeriod(today.slice(0, 7));
  assert.deepEqual(monthPeriod("2027-02"), { from: "2027-02-01", to: "2027-02-28" });
  assert.deepEqual(readPeriod({}), month);
  assert.deepEqual(readPeriod({ from: "2026-13-01", to: "2026-12-01" }), month);
  assert.deepEqual(readPeriod({ from: ["2026-12-01"], to: "x" }), month);
  assert.deepEqual(readPeriod({ from: "2026-12-31", to: "2026-12-01" }), { from: "2026-12-01", to: "2026-12-31" });
});
