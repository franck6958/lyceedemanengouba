/*
 * What the database itself refuses, whoever asks: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";

assertTestDatabase();

let school: string;
let year: string;
let student: string;
let bursar: string;
let principal: string;
const day = (d: string) => new Date(d);

const payment = (data = {}) =>
  prisma.payment.create({
    data: {
      establishmentId: school,
      studentId: student,
      schoolYearId: year,
      amount: 10_000,
      method: "cash",
      receiptNumber: randomUUID(),
      cashDay: day("2026-12-20"),
      recordedByName: "TEST",
      ...data,
    },
  });
const proof = async () =>
  (
    await prisma.expenseProof.create({
      data: {
        establishmentId: school,
        name: "facture.pdf",
        mime: "application/pdf",
        data: Buffer.from("%PDF"),
      },
    })
  ).id;
const expense = async (data = {}) =>
  prisma.expense.create({
    data: {
      establishmentId: school,
      schoolYearId: year,
      number: randomUUID(),
      category: "Fournitures",
      beneficiary: "Librairie",
      reason: "Craies",
      amount: 5_000,
      method: "cash",
      status: "validated",
      cashDay: day("2026-12-20"),
      proofId: await proof(),
      recordedByUserId: bursar,
      recordedByName: "TEST",
      ...data,
    },
  });
const ask = (target: { paymentId: string } | { expenseId: string }) =>
  prisma.cancellationRequest.create({
    data: {
      establishmentId: school,
      reason: "Erreur de montant",
      requestedByUserId: bursar,
      requestedByName: "TEST",
      ...target,
    },
  });
const decide = (id: string, by: string, status: "accepted" | "refused") =>
  prisma.cancellationRequest.update({
    where: { id },
    data: { status, decidedByUserId: by, decidedByName: "D", decidedAt: new Date() },
  });
/** Refused with this very error, and not another one. */
const refused = (work: Promise<unknown>, code: string) =>
  assert.rejects(work, (error) =>
    JSON.stringify(error, Object.getOwnPropertyNames(error)).includes(code)
      ? true
      : assert.fail(`expected ${code}: ${error}`)
  );

before(async () => {
  await emptyTestDatabase();
  school = (
    await prisma.establishment.create({
      data: { name: "Lycée test", expenseThreshold: 50_000 },
    })
  ).id;
  year = (
    await prisma.schoolYear.create({
      data: {
        establishmentId: school,
        label: "2026-2027",
        startDate: day("2026-09-01"),
        endDate: day("2027-07-15"),
        isCurrent: true,
      },
    })
  ).id;
  student = (
    await prisma.student.create({
      data: { establishmentId: school, matricule: "M1", firstName: "A", lastName: "B" },
    })
  ).id;
  const user = async (role: "intendant" | "direction") =>
    (
      await prisma.user.create({
        data: { establishmentId: school, email: `${role}@example.test`, passwordHash: "x", role },
      })
    ).id;
  bursar = await user("intendant");
  principal = await user("direction");
});

after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("a payment, an expense and its proof can be neither changed nor deleted", async () => {
  const p = await payment();
  const e = await expense();
  await refused(prisma.payment.update({ where: { id: p.id }, data: { amount: 1 } }), "finance_immutable");
  await refused(prisma.payment.update({ where: { id: p.id }, data: { recordedByName: "X" } }), "finance_immutable");
  await refused(prisma.payment.delete({ where: { id: p.id } }), "finance_immutable");
  await refused(prisma.payment.deleteMany(), "finance_immutable");
  await refused(prisma.expense.update({ where: { id: e.id }, data: { amount: 1 } }), "finance_immutable");
  await refused(prisma.expense.delete({ where: { id: e.id } }), "finance_immutable");
  await refused(prisma.expenseProof.update({ where: { id: e.proofId! }, data: { name: "x" } }), "finance_immutable");
  await refused(prisma.expenseProof.delete({ where: { id: e.proofId! } }), "finance_immutable");
  assert.deepEqual(await prisma.payment.findUnique({ where: { id: p.id } }), p);
  assert.deepEqual(await prisma.expense.findUnique({ where: { id: e.id } }), e);
});

test("the audit log only grows, and still names a deleted account", async () => {
  const user = await prisma.user.create({
    data: { establishmentId: school, email: "gone@example.test", passwordHash: "x", role: "intendant" },
  });
  const log = await prisma.auditLog.create({
    data: { establishmentId: school, actorUserId: user.id, action: "create", entityType: "payment" },
  });
  await refused(prisma.auditLog.update({ where: { id: log.id }, data: { action: "x" } }), "finance_immutable");
  await refused(prisma.auditLog.update({ where: { id: log.id }, data: { actorLabel: "x" } }), "finance_immutable");
  await refused(prisma.auditLog.delete({ where: { id: log.id } }), "finance_immutable");
  await prisma.user.delete({ where: { id: user.id } });
  const kept = await prisma.auditLog.findUniqueOrThrow({ where: { id: log.id } });
  assert.equal(kept.actorUserId, null);
  assert.equal(kept.actorLabel, "gone@example.test (intendant)");
});

test("a cancellation takes an accepted request, by someone else, once", async () => {
  const p = await payment();
  const reversal = (data = {}) =>
    payment({ amount: -p.amount, reversesId: p.id, ...data });
  await refused(reversal(), "finance_needs_approval");
  const request = await ask({ paymentId: p.id });
  await refused(ask({ paymentId: p.id }), "finance_already_asked");
  await refused(reversal(), "finance_needs_approval");
  await refused(decide(request.id, bursar, "accepted"), "finance_self_approval");
  await decide(request.id, principal, "accepted");
  await refused(decide(request.id, principal, "refused"), "finance_immutable");
  await refused(reversal({ amount: -1 }), "finance_invalid");
  const undo = await reversal();
  await assert.rejects(reversal());
  await refused(ask({ paymentId: undo.id }), "finance_invalid");
  const { _sum } = await prisma.payment.aggregate({
    where: { id: { in: [p.id, undo.id] } },
    _sum: { amount: true },
  });
  assert.equal(_sum.amount, 0);
  assert.deepEqual(await prisma.payment.findUnique({ where: { id: p.id } }), p);
});

test("a refused request leaves the payment, and can be made again", async () => {
  const p = await payment();
  await decide((await ask({ paymentId: p.id })).id, principal, "refused");
  await refused(payment({ amount: -p.amount, reversesId: p.id }), "finance_needs_approval");
  await ask({ paymentId: p.id });
});

test("an expense above the threshold waits for someone else", async () => {
  await refused(expense({ amount: 50_001 }), "finance_needs_approval");
  await expense({ amount: 50_000 });
  const waiting = await expense({ amount: 50_001, status: "pending", cashDay: null });
  const answer = (by: string) =>
    prisma.expense.update({
      where: { id: waiting.id },
      data: { status: "validated", cashDay: day("2026-12-20"), decidedByUserId: by, decidedByName: "D" },
    });
  await refused(answer(bursar), "finance_self_approval");
  await refused(
    prisma.expense.update({ where: { id: waiting.id }, data: { amount: 10 } }),
    "finance_immutable"
  );
  await answer(principal);
  await refused(answer(principal), "finance_immutable");
});

test("without a threshold, every expense waits; without a proof, none is taken", async () => {
  await refused(expense({ proofId: null }), "Expense_proof_check");
  await prisma.establishment.update({ where: { id: school }, data: { expenseThreshold: null } });
  await refused(expense({ amount: 1 }), "finance_needs_approval");
  await prisma.establishment.update({ where: { id: school }, data: { expenseThreshold: 50_000 } });
});

test("amounts and links that make no sense are refused", async () => {
  await refused(payment({ amount: 0 }), "finance_invalid");
  await refused(payment({ amount: -5 }), "finance_invalid");
  await refused(payment({ method: "credit" }), "Payment_method_check");
  const key = randomUUID();
  await payment({ requestKey: key });
  await assert.rejects(payment({ requestKey: key }));
  const other = await prisma.establishment.create({ data: { name: "Autre" } });
  await refused(payment({ establishmentId: other.id }), "finance_invalid");
});

test("nothing is written on a closed day or before it, even at the same moment", async () => {
  const close = (d: string) =>
    prisma.cashClosing.create({
      data: {
        establishmentId: school,
        day: day(d),
        expectedCash: 0,
        countedCash: 0,
        expectedBank: 0,
        closedByName: "TEST",
      },
    });
  await refused(close("2999-01-01"), "finance_day_ahead");
  // Entries that race with the closing are either before it or refused.
  const race = await Promise.allSettled([
    ...Array.from({ length: 10 }, () => payment({ cashDay: day("2026-12-21") })),
    close("2026-12-21"),
    ...Array.from({ length: 10 }, () => payment({ cashDay: day("2026-12-21") })),
  ]);
  assert.equal(race[10].status, "fulfilled");
  const closing = await prisma.cashClosing.findFirstOrThrow({ where: { establishmentId: school } });
  const late = await prisma.payment.count({
    where: { cashDay: day("2026-12-21") },
  });
  assert.equal(late, race.filter((r) => r.status === "fulfilled").length - 1);
  await refused(payment({ cashDay: day("2026-12-21") }), "finance_day_closed");
  await refused(payment({ cashDay: day("2026-12-01") }), "finance_day_closed");
  await refused(expense({ cashDay: day("2026-12-21") }), "finance_day_closed");
  await refused(close("2026-12-21"), "finance_day_closed");
  await refused(
    prisma.cashClosing.update({ where: { id: closing.id }, data: { countedCash: 1 } }),
    "finance_immutable"
  );
  await refused(prisma.cashClosing.delete({ where: { id: closing.id } }), "finance_immutable");
  await payment({ cashDay: day("2026-12-22") });
});

test("a discount is withdrawn, never changed; a counter never goes back", async () => {
  const cut = await prisma.feeAdjustment.create({
    data: {
      establishmentId: school,
      studentId: student,
      schoolYearId: year,
      kind: "discount",
      amount: 5_000,
      reason: "Fratrie",
      createdByName: "D",
    },
  });
  const where = { id: cut.id };
  await refused(prisma.feeAdjustment.update({ where, data: { amount: 1 } }), "finance_immutable");
  await refused(prisma.feeAdjustment.delete({ where }), "finance_immutable");
  await prisma.feeAdjustment.update({ where, data: { withdrawnAt: new Date(), withdrawnByName: "D" } });
  await refused(prisma.feeAdjustment.update({ where, data: { withdrawnAt: null } }), "finance_immutable");

  const id = { establishmentId_series_year: { establishmentId: school, series: "REC", year: 2026 } };
  await prisma.financeCounter.create({ data: { establishmentId: school, series: "REC", year: 2026, last: 5 } });
  await refused(prisma.financeCounter.update({ where: id, data: { last: 4 } }), "finance_immutable");
  await refused(prisma.financeCounter.delete({ where: id }), "finance_immutable");
});
