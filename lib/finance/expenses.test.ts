/*
 * Expenses, the threshold, their proof and their cancellation: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";
import { expenseSchema, thresholdSchema } from "@/lib/validation/finance";
import { countWaiting, decideCancellation, requestCancellation } from "./cancellations";
import { decideExpense, getExpenses, recordExpense, setExpenseThreshold } from "./expenses";
import { checkProof } from "./proof";
import { getFinanceSummary } from "./summary";

assertTestDatabase();

let school: string;
let bursar: SessionProfile;
let principal: SessionProfile;
let stranger: SessionProfile;

const bytes = (text: string) => new Uint8Array(Buffer.from(text));
const proof = { name: "facture.pdf", mime: "application/pdf", data: bytes("%PDF-1.4") };
const spend = (amount: number, more = {}, key: string = randomUUID(), again = true, by = bursar) =>
  recordExpense(
    by,
    {
      expense: {
        category: "supplies", beneficiary: "Librairie du centre", reason: "Craies et registres",
        amount, method: "cash", ...more,
      },
      request_key: key,
      again,
    },
    proof
  );
async function spent(work: ReturnType<typeof spend>) {
  const result = await work;
  assert.ok("expense" in result && result.expense, JSON.stringify(result));
  return result.expense;
}
const total = async () => (await getFinanceSummary(school))!.spent.total;
const row = (id: string) => prisma.expense.findUniqueOrThrow({ where: { id } });
const answer = (id: string, accept: boolean, by = principal) =>
  decideExpense(by, { request_id: id, accept, note: accept ? undefined : "Trop cher" });

before(async () => {
  await emptyTestDatabase();
  const newSchool = async (name: string) => {
    const { id } = await prisma.establishment.create({ data: { name } });
    await prisma.schoolYear.create({
      data: {
        establishmentId: id, label: "2026-2027", isCurrent: true,
        startDate: new Date("2026-09-01"), endDate: new Date("2027-07-15"),
      },
    });
    return id;
  };
  const person = async (establishmentId: string, role: UserRole): Promise<SessionProfile> => {
    const user = await prisma.user.create({
      data: { establishmentId, role, email: `${randomUUID()}@example.test`, passwordHash: "x" },
    });
    return {
      id: user.id, email: user.email, establishmentId, role, sectionScope: null,
      staffId: null, studentId: null, guardianId: null, preferredLocale: "fr",
    };
  };
  school = await newSchool("Lycée test");
  bursar = await person(school, "intendant");
  principal = await person(school, "direction");
  stranger = await person(await newSchool("Autre lycée"), "direction");
});
after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("without a threshold, every expense waits and counts for nothing", async () => {
  const e = await spent(spend(100));
  assert.equal(e.status, "pending");
  assert.match(e.number, /^DEP-\d{4}-000001$/);
  assert.equal((await row(e.id)).cashDay, null);
  assert.equal(await total(), 0);
  assert.equal(await countWaiting(school), 1);
  assert.deepEqual(await answer(e.id, false), { success: true });
  assert.equal(await total(), 0);
  assert.equal(await countWaiting(school), 0);
});

test("the threshold: up to it at once, above it by the administration", async () => {
  assert.deepEqual(await setExpenseThreshold(principal, 50_000), { success: true });
  const small = await spent(spend(50_000));
  assert.equal(small.status, "validated");
  assert.equal((await row(small.id)).cashDay!.toISOString().slice(0, 10), schoolToday());
  const big = await spent(spend(50_001));
  assert.equal(big.status, "pending");
  assert.equal(await total(), 50_000);

  assert.deepEqual(await answer(big.id, true, bursar), { error: "finance_self_approval" });
  assert.deepEqual(await answer(big.id, true, stranger), { error: "not_found" });
  assert.equal((await row(big.id)).status, "pending");
  // Two people answering at the same moment: only one is heard.
  const both = await Promise.all([answer(big.id, true), answer(big.id, false)]);
  assert.equal(both.filter((r) => "success" in r).length, 1);
  assert.equal(both.filter((r) => "error" in r && r.error === "answered").length, 1);
  const kept = await row(big.id);
  assert.equal(await total(), kept.status === "validated" ? 100_001 : 50_000);
  assert.equal(kept.decidedByUserId, principal.id);

  // Lowering the threshold changes nothing for what is recorded already.
  await setExpenseThreshold(principal, 10);
  assert.equal((await row(small.id)).status, "validated");
  assert.equal((await spent(spend(11))).status, "pending");
  await setExpenseThreshold(principal, 50_000);
  const log = await prisma.auditLog.findMany({ where: { entityType: "expense_threshold" } });
  assert.equal(log.length, 3);
  assert.ok(log.every((l) => l.actorUserId === principal.id));
});

test("the same request, sent many times at once, records one expense", async () => {
  const key = randomUUID();
  const before = await total();
  const sent = await Promise.all(Array.from({ length: 8 }, () => spent(spend(700, {}, key))));
  assert.equal(new Set(sent.map((e) => e.id)).size, 1);
  assert.equal(sent.filter((e) => !e.repeated).length, 1);
  assert.equal(await total(), before + 700);
  assert.deepEqual(await spend(701, {}, key), { error: "invalid" });
  // No proof is left behind without its expense.
  assert.equal(await prisma.expenseProof.count({ where: { expense: null } }), 0);
});

test("the same expense twice in a day takes a confirmation", async () => {
  const first = await spent(spend(4_321));
  const second = await spend(4_321, { beneficiary: "LIBRAIRIE du centre" }, randomUUID(), false);
  assert.deepEqual(second, { error: "similar", number: first.number });
  assert.ok("expense" in (await spend(4_321, {}, randomUUID(), true)));
});

test("numbers follow one another without a gap, even at the same moment", async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => spent(spend(1_000 + i))));
  const numbers = (
    await prisma.expense.findMany({ where: { establishmentId: school, reversesId: null } })
  )
    .map((e) => Number(e.number.split("-")[2]))
    .sort((a, b) => a - b);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
});

test("a cancelled expense comes off the totals and stays visible", async () => {
  const before = await total();
  const { balance } = (await getFinanceSummary(school))!;
  const e = await spent(spend(9_000));
  const original = await row(e.id);
  assert.equal((await getFinanceSummary(school))!.balance, balance - 9_000);
  const ask = () => requestCancellation(bursar, { expense_id: e.id, reason: "Payée deux fois" });
  assert.deepEqual(await ask(), { success: true });
  assert.deepEqual(await ask(), { error: "finance_already_asked" });
  assert.equal(await total(), before + 9_000);
  const { id } = await prisma.cancellationRequest.findFirstOrThrow({ where: { expenseId: e.id } });
  const decide = (by: SessionProfile) => decideCancellation(by, { request_id: id, accept: true });
  assert.deepEqual(await decide(bursar), { error: "finance_self_approval" });
  assert.deepEqual(await decide(stranger), { error: "not_found" });
  const done = await decide(principal);
  assert.ok("number" in done && /^ANN-\d{4}-\d{6}$/.test(done.number!));
  assert.deepEqual(await decide(principal), { error: "answered" });
  assert.equal(await total(), before);
  assert.equal((await getFinanceSummary(school))!.balance, balance);
  assert.deepEqual(await row(e.id), original);
  const undo = await prisma.expense.findUniqueOrThrow({ where: { reversesId: e.id } });
  assert.equal(undo.amount, -9_000);
});

test("an expense that waits cannot be cancelled, only refused", async () => {
  const e = await spent(spend(60_000));
  assert.deepEqual(
    await requestCancellation(bursar, { expense_id: e.id, reason: "Trop vite" }),
    { error: "finance_invalid" }
  );
  assert.deepEqual(await answer(e.id, false), { success: true });
});

test("the list filters, adds up and never mixes schools", async () => {
  const month = schoolToday().slice(0, 7);
  const all = await getExpenses(school, {}, 1);
  assert.equal(all.items.length, 10);
  assert.equal(all.amount, await total());
  assert.equal((await getExpenses(school, { month }, 1)).total, all.total);
  assert.equal((await getExpenses(school, { month: "2025-01" }, 1)).total, 0);
  assert.equal((await getExpenses(school, { category: "transport" }, 1)).total, 0);
  const refused = await getExpenses(school, { status: "refused" }, 1);
  assert.ok(refused.total >= 2);
  assert.equal(refused.amount, 0);
  assert.equal((await getExpenses(school, {}, 9_999)).page, Math.ceil(all.total / 10));
  assert.equal((await getExpenses(stranger.establishmentId, {}, 1)).total, 0);
});

test("only a PDF or a photo is a proof, whatever its name says", () => {
  const error = (name: string, data: Uint8Array<ArrayBuffer>) => {
    const result = checkProof(name, data);
    return "error" in result ? result.error : null;
  };
  assert.equal(error("facture.pdf", bytes("%PDF-1.7")), null);
  assert.equal(error("facture.pdf", bytes("<html>")), "file_type");
  assert.equal(error("page.html", bytes("%PDF-1.7")), "file_type");
  assert.equal(error("photo.jpg", bytes("%PDF-1.7")), "file_type");
  assert.equal(error("vide.pdf", bytes("")), "file_type");
  assert.equal(error("gros.pdf", new Uint8Array(MAX_ATTACHMENT_BYTES + 1)), "file_size");
  const named = checkProof("../..\\a/fac\nture.pdf", bytes("%PDF"));
  assert.ok("proof" in named && !/[/\\\n]/.test(named.proof.name));
});

test("amounts are whole, above zero, and only cash goes without a reference", () => {
  const ok = (more: object) =>
    expenseSchema.safeParse({
      category: "other", beneficiary: "Eneo", reason: "Électricité", amount: 500, method: "cash", ...more,
    }).success;
  assert.ok(ok({}));
  for (const amount of [0, -5, 10.5, NaN, 100_000_001]) assert.ok(!ok({ amount }), `${amount}`);
  assert.ok(!ok({ method: "bank" }));
  assert.ok(ok({ method: "bank", reference: "VIR 12" }));
  assert.ok(!ok({ category: "Fournitures" }));
  assert.ok(!ok({ beneficiary: " " }));
  assert.ok(thresholdSchema.safeParse(null).success);
  assert.ok(!thresholdSchema.safeParse(-1).success);
});

// Last: the day stays closed.
test("once the day is closed, nothing more is spent on it", async () => {
  const waiting = await spent(spend(70_000));
  await prisma.cashClosing.create({
    data: {
      establishmentId: school, day: new Date(schoolToday()), expectedCash: 0,
      countedCash: 0, expectedBank: 0, closedByName: "TEST",
    },
  });
  assert.deepEqual(await spend(500), { error: "finance_day_closed" });
  // Accepted after the closing, it belongs to the next day.
  assert.deepEqual(await answer(waiting.id, true), { success: true });
  const next = new Date(new Date(schoolToday()).getTime() + 86_400_000);
  assert.deepEqual((await row(waiting.id)).cashDay, next);
});
