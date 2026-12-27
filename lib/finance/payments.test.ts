/*
 * Payments, receipts, cancellations and balances: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import {
  computeArrears,
  computeStudentBalance,
  computeStudentBalances,
  getStudentInstallments,
} from "@/lib/fees";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";
import { decideCancellation, requestCancellation } from "./cancellations";
import { writeInBook } from "./ledger";
import {
  addReduction,
  claimOriginal,
  recordConfirmedPayment,
  recordPayment,
  withdrawReduction,
} from "./payments";
import { computeLateAmounts, sendReminders } from "./reminders";
import { getStudentRows, getUnpaid } from "./students";
import { getFinanceSummary } from "./summary";

assertTestDatabase();

let school: string;
let last: { id: string; startDate: Date };
let year: { id: string; startDate: Date };
let oldClass: string;
let klass: string;
let bursar: SessionProfile;
let principal: SessionProfile;
let count = 0;

const FEES = 60_000; // 10 000 for everyone, 50 000 for the class
const OLD_FEES = 40_000;

/** A student of this year's class, and of last year's when asked. */
async function student({ before = false } = {}) {
  const { id } = await prisma.student.create({
    data: {
      establishmentId: school,
      matricule: `M${++count}`,
      firstName: "TEST",
      lastName: `Student ${count}`,
      enrollments: {
        create: [
          { classId: klass, schoolYearId: year.id },
          ...(before ? [{ classId: oldClass, schoolYearId: last.id }] : []),
        ],
      },
    },
  });
  return id;
}
const pay = (studentId: string, amount: number, more = {}, key: string = randomUUID()) =>
  recordPayment(bursar, {
    payment: {
      student_id: studentId,
      school_year_id: year.id,
      amount,
      method: "cash",
      ...more,
    },
    request_key: key,
    again: true,
  });
async function paid(work: ReturnType<typeof pay>) {
  const result = await work;
  assert.ok("payment" in result && result.payment, JSON.stringify(result));
  return result.payment;
}
const numberOf = (receipt: string) => Number(receipt.split("-")[2]);
async function requestFor(paymentId: string) {
  assert.deepEqual(
    await requestCancellation(bursar, { payment_id: paymentId, reason: "Mauvais montant" }),
    { success: true }
  );
  return (
    await prisma.cancellationRequest.findFirstOrThrow({
      where: { paymentId, status: "pending" },
    })
  ).id;
}
const accept = (id: string, by = principal) =>
  decideCancellation(by, { request_id: id, accept: true });

before(async () => {
  await emptyTestDatabase();
  school = (await prisma.establishment.create({ data: { name: "Lycée test" } })).id;
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "Francophone", nameEn: "French" },
  });
  const newYear = (label: string, start: string, end: string, isCurrent: boolean) =>
    prisma.schoolYear.create({
      data: {
        establishmentId: school, label, isCurrent,
        startDate: new Date(start), endDate: new Date(end),
      },
    });
  last = await newYear("2025-2026", "2025-09-01", "2026-07-15", false);
  year = await newYear("2026-2027", "2026-09-01", "2027-07-15", true);
  const newClass = async (schoolYearId: string) =>
    (
      await prisma.class.create({
        data: {
          establishmentId: school, sectionId: section.id, schoolYearId,
          name: "1ère C", level: "1ère",
        },
      })
    ).id;
  oldClass = await newClass(last.id);
  klass = await newClass(year.id);
  const other = await newClass(year.id).catch(async () =>
    (
      await prisma.class.create({
        data: {
          establishmentId: school, sectionId: section.id, schoolYearId: year.id,
          name: "1ère D", level: "1ère",
        },
      })
    ).id
  );
  const fee = (schoolYearId: string, classId: string | null, amount: number) => ({
    establishmentId: school, schoolYearId, classId, amount, category: "Frais",
  });
  await prisma.feeSchedule.createMany({
    data: [
      fee(last.id, null, OLD_FEES),
      fee(year.id, null, 10_000),
      fee(year.id, klass, 50_000),
      fee(year.id, other, 99_000),
    ],
  });
  const user = async (role: UserRole) =>
    (await prisma.user.create({
      data: {
        establishmentId: school, email: `${role}@example.test`, passwordHash: "x",
        role, displayName: `TEST ${role}`,
      },
    })) as unknown as SessionProfile;
  bursar = await user("intendant");
  principal = await user("direction");
});

after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("payments made at the same moment get different numbers, in a row", async () => {
  const id = await student();
  const outsider = (
    await prisma.student.create({
      data: { establishmentId: school, matricule: "OUT", firstName: "TEST", lastName: "Out" },
    })
  ).id;
  const results = await Promise.all(
    // One in four is refused: it must not leave a hole.
    Array.from({ length: 40 }, (_, n) => pay(n % 4 === 3 ? outsider : id, 100 + n))
  );
  const receipts = results.flatMap((r) =>
    "payment" in r && r.payment ? [r.payment.receiptNumber] : []
  );
  assert.equal(receipts.length, 30);
  assert.equal(results.filter((r) => r.error === "not_enrolled").length, 10);
  const today = schoolToday().slice(0, 4);
  assert.ok(receipts.every((r) => new RegExp(`^REC-${today}-\\d{6}$`).test(r)), receipts[0]);
  assert.deepEqual(
    receipts.map(numberOf).sort((a, b) => a - b),
    Array.from({ length: 30 }, (_, n) => n + 1)
  );
  // Each entry is in the audit log, with who made it.
  assert.equal(
    await prisma.auditLog.count({
      where: { entityType: "payment", action: "create", actorUserId: bursar.id },
    }),
    30
  );
});

test("the same request sent five times is recorded once", async () => {
  const id = await student();
  const key = randomUUID();
  const all = await Promise.all(Array.from({ length: 5 }, () => paid(pay(id, 5_000, {}, key))));
  assert.equal(new Set(all.map((p) => p.receiptNumber)).size, 1);
  assert.equal(all.filter((p) => !p.repeated).length, 1);
  assert.equal(await prisma.payment.count({ where: { studentId: id } }), 1);
  // The same key for something else is not the same request.
  assert.deepEqual(await pay(id, 6_000, {}, key), { error: "invalid" });
});

test("an identical payment the same day has to be confirmed", async () => {
  const id = await student();
  const first = await paid(pay(id, 7_000));
  const second = {
    payment: { student_id: id, school_year_id: year.id, amount: 7_000, method: "cash" as const },
    request_key: randomUUID(),
    again: false,
  };
  assert.deepEqual(await recordPayment(bursar, second), {
    error: "similar",
    receiptNumber: first.receiptNumber,
  });
  await paid(recordPayment(bursar, { ...second, again: true }));
  assert.equal((await computeStudentBalance(id, year.id)).totalPaid, 14_000);
});

test("what is left is exact, with instalments, a discount and a cancellation", async () => {
  const id = await student();
  const left = async () => {
    const one = await computeStudentBalance(id, year.id);
    const many = (await computeStudentBalances([id], year.id)).get(id)!;
    assert.equal(many.balance, one.balance);
    assert.equal(one.balance, one.totalDue - one.totalPaid);
    return one.balance;
  };
  assert.equal(await left(), FEES);
  await prisma.feeInstallment.createMany({
    data: [
      ["Tranche 1", 30_000, "2026-10-01"],
      ["Tranche 2", 20_000, "2026-11-01"],
      ["Tranche 3", 10_000, "2999-01-01"],
    ].map(([label, amount, due]) => ({
      establishmentId: school, studentId: id, schoolYearId: year.id,
      label: label as string, amount: amount as number, dueDate: new Date(due as string),
    })),
  });
  await paid(pay(id, 25_000));
  const wrong = await paid(pay(id, 20_000, { method: "cheque", reference: "CH-1" }));
  assert.equal(await left(), 15_000);
  let plan = await getStudentInstallments(id, year.id);
  assert.deepEqual(plan.rows.map((r) => r.remaining), [0, 5_000, 10_000]);
  assert.equal(plan.overdueAmount, 5_000);

  const original = await prisma.payment.findUniqueOrThrow({ where: { id: wrong.id } });
  const total = (await getFinanceSummary(school))!.total.amount;
  const answer = await accept(await requestFor(wrong.id));
  assert.ok("success" in answer);
  assert.match(answer.number!, /^ANN-\d{4}-\d{6}$/);
  assert.equal(await left(), 35_000);
  assert.equal((await getFinanceSummary(school))!.total.amount, total - 20_000);
  plan = await getStudentInstallments(id, year.id);
  assert.deepEqual(plan.rows.map((r) => r.remaining), [5_000, 20_000, 10_000]);
  // The first entry has not moved, and the second one says what it cancels.
  assert.deepEqual(await prisma.payment.findUnique({ where: { id: wrong.id } }), original);
  const undo = await prisma.payment.findUniqueOrThrow({ where: { reversesId: wrong.id } });
  assert.deepEqual(
    [undo.amount, undo.method, undo.receiptNumber, undo.recordedByName],
    [-20_000, "cheque", answer.number, "TEST direction"]
  );

  const reduction = (amount: number) =>
    addReduction(principal, {
      student_id: id, school_year_id: year.id, kind: "discount", amount, reason: "Fratrie",
    });
  assert.deepEqual(await reduction(FEES + 1), { error: "too_much" });
  await reduction(15_000);
  assert.equal(await left(), 20_000);
  // It shortens the plan from its end.
  plan = await getStudentInstallments(id, year.id);
  assert.deepEqual(plan.rows.map((r) => r.remaining), [5_000, 15_000, 0]);
  const { id: cut } = await prisma.feeAdjustment.findFirstOrThrow({ where: { studentId: id } });
  assert.deepEqual(await withdrawReduction(principal, cut), { success: true });
  assert.deepEqual(await withdrawReduction(principal, cut), { error: "not_found" });
  assert.equal(await left(), 35_000);
});

test("a cancellation is asked, answered by someone else, and done once", async () => {
  const id = await student();
  const p = await paid(pay(id, 9_000));
  const request = await requestFor(p.id);
  assert.deepEqual(
    await requestCancellation(bursar, { payment_id: p.id, reason: "Encore une fois" }),
    { error: "finance_already_asked" }
  );
  assert.deepEqual(await accept(request, bursar), { error: "finance_self_approval" });
  assert.equal(await prisma.payment.count({ where: { studentId: id } }), 1);
  // Two answers at the same moment: one counts.
  const answers = await Promise.all([accept(request), accept(request), accept(request)]);
  assert.equal(answers.filter((a) => "success" in a).length, 1);
  assert.equal(answers.filter((a) => "error" in a && a.error === "answered").length, 2);
  assert.equal((await computeStudentBalance(id, year.id)).totalPaid, 0);
  assert.equal(await prisma.payment.count({ where: { studentId: id } }), 2);
});

test("a refused request leaves the payment", async () => {
  const id = await student();
  const p = await paid(pay(id, 9_000));
  await decideCancellation(principal, {
    request_id: await requestFor(p.id), accept: false, note: "Montant exact",
  });
  assert.equal((await computeStudentBalance(id, year.id)).totalPaid, 9_000);
});

test("arrears follow the student, and go down when last year is paid", async () => {
  const id = await student({ before: true });
  const owed = async () => (await computeArrears(school, year, id)).get(id)?.total ?? 0;
  assert.equal(await owed(), OLD_FEES);
  const row = (await getStudentRows(school, year)).find((r) => r.id === id)!;
  assert.deepEqual([row.balance, row.arrears], [FEES, OLD_FEES]);
  assert.equal((await computeLateAmounts(school, year)).get(id), OLD_FEES);
  const p = await paid(pay(id, OLD_FEES, { school_year_id: last.id }));
  assert.equal(await owed(), 0);
  // Entered today, but for last year: this year's balance has not moved.
  assert.equal((await computeStudentBalance(id, year.id)).balance, FEES);
  await accept(await requestFor(p.id));
  assert.equal(await owed(), OLD_FEES);
  // Someone who was not there last year owes nothing for it.
  const other = await student();
  assert.equal((await computeArrears(school, year, other)).size, 0);
});

test("the unpaid list and the reminders agree", async () => {
  const late = await student({ before: true });
  const upToDate = await student();
  await paid(pay(upToDate, FEES));
  const { rows } = await getUnpaid(school, year);
  assert.equal(rows.find((r) => r.id === upToDate), undefined);
  assert.deepEqual(
    rows.filter((r) => r.id === late).map((r) => [r.late, r.balance, r.reachable]),
    [[OLD_FEES, FEES, false]]
  );
  // Nobody to write to: it is said, and not counted as sent.
  assert.deepEqual(await sendReminders(bursar, [late, upToDate]), {
    sent: 0, unreached: 1, skipped: 1,
  });
  assert.deepEqual(await sendReminders(bursar, [late]), { sent: 0, unreached: 0, skipped: 1 });
  assert.ok((await getUnpaid(school, year)).rows.find((r) => r.id === late)!.lastReminder);
});

test("one original receipt, whoever prints at the same moment", async () => {
  const p = await paid(pay(await student(), 1_000));
  assert.equal(await claimOriginal(principal, p.id), false);
  const prints = await Promise.all(Array.from({ length: 5 }, () => claimOriginal(bursar, p.id)));
  assert.equal(prints.filter(Boolean).length, 1);
  assert.equal(await claimOriginal(bursar, p.id), false);
});

test("another school's student cannot be paid for", async () => {
  const other = await prisma.establishment.create({ data: { name: "Autre" } });
  const stranger = await prisma.student.create({
    data: { establishmentId: other.id, matricule: "X", firstName: "TEST", lastName: "X" },
  });
  assert.deepEqual(await pay(stranger.id, 1_000), { error: "not_enrolled" });
});

// Last: it closes the day.
test("after the closing, no payment is taken; Mobile Money and answers go to the next day", async () => {
  const id = await student();
  const p = await paid(pay(id, 3_000));
  const request = await requestFor(p.id);
  const today = new Date(schoolToday());
  await prisma.cashClosing.create({
    data: {
      establishmentId: school, day: today, expectedCash: 0, countedCash: 0,
      expectedBank: 0, closedByName: "TEST",
    },
  });
  assert.deepEqual(await pay(id, 4_000), { error: "finance_day_closed" });
  const mobile = await writeInBook(school, (tx) =>
    recordConfirmedPayment(tx, {
      establishmentId: school, studentId: id, schoolYearId: year.id,
      amount: 2_000, reference: "MOMO",
    })
  );
  assert.ok("success" in (await accept(request)));
  const next = new Date(today.getTime() + 86_400_000);
  const days = await prisma.payment.findMany({
    where: { OR: [{ id: mobile.id }, { reversesId: p.id }] },
    select: { cashDay: true },
  });
  assert.deepEqual(days.map((d) => d.cashDay), [next, next]);
  assert.equal((await computeStudentBalance(id, year.id)).totalPaid, 2_000);
});
