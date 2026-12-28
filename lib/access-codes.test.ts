/* Accounts opened with the code of a coupon: npm run test:db. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import {
  addChildWithCode,
  canGiveCodes,
  findAccountWithoutEmail,
  findPupilForCode,
  getClassCodeRows,
  openParentAccount,
  openPupilAccount,
  renewCode,
  takeCoupons,
} from "@/lib/access-codes";
import {
  CODE_ALPHABET,
  couponHash,
  readCouponHash,
  showCode,
} from "@/lib/access-code-format";
import type { SessionProfile, UserRole } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";
import { parentAccessSchema, pupilAccessSchema } from "@/lib/validation/access-code";

assertTestDatabase();
process.env.AUTH_SECRET ??= "secret-for-tests";

const PASSWORD = "Bonjour2026";
let school: string;
let year: string;
let klass: string;
let otherClass: string;
let teacher: string;
let count = 0;

/** A pupil of the class, with a matricule nobody else has. */
async function pupil(classId = klass, guardianId?: string) {
  const matricule = `T-${++count}`;
  const { id } = await prisma.student.create({
    data: {
      establishmentId: school, matricule, firstName: "Paul", lastName: `NGONO ${count}`,
      enrollments: { create: { classId, schoolYearId: year } },
      ...(guardianId && { guardians: { create: { guardianId, relationship: "Mère" } } }),
    },
  });
  return { id, matricule };
}
const profile = (role: UserRole, more: Partial<SessionProfile> = {}): SessionProfile => ({
  id: "x", email: null, establishmentId: school, role, sectionScope: null,
  staffId: null, studentId: null, guardianId: null, preferredLocale: "fr", ...more,
});
const asPupil = (matricule: string, code: string, more = {}) =>
  openPupilAccount({ matricule, code, password: PASSWORD, email: "", ...more }, "fr");
let phones = 0;
const newPhone = () => `+237 6 55 00 ${String(++phones).padStart(4, "0")}`;
const asParent = (matricule: string, code: string, phone: string, more = {}) =>
  openParentAccount(
    {
      matricule, code, phone, password: PASSWORD, email: "", last_name: "MBARGA",
      first_name: "Anne", relationship: "mother", ...more,
    },
    "fr"
  );
const users = (studentId: string) => prisma.user.count({ where: { studentId } });

before(async () => {
  await emptyTestDatabase();
  school = (await prisma.establishment.create({ data: { name: "Test" } })).id;
  year = (await prisma.schoolYear.create({
    data: {
      establishmentId: school, label: "2026-2027", isCurrent: true,
      startDate: new Date("2026-09-07"), endDate: new Date("2027-07-30"),
    },
  })).id;
  const section = (await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  })).id;
  teacher = (await prisma.staff.create({
    data: { establishmentId: school, firstName: "A", lastName: "B", position: "Enseignant" },
  })).id;
  const add = (name: string, mainTeacherId?: string) =>
    prisma.class.create({
      data: { establishmentId: school, schoolYearId: year, sectionId: section, name, level: "6ème", mainTeacherId },
    });
  klass = (await add("6ème A", teacher)).id;
  otherClass = (await add("6ème B")).id;
});
after(() => prisma.$disconnect());

test("a coupon opens the pupil's account once, without an e-mail", async () => {
  const p = await pupil(otherClass);
  const coupon = (await takeCoupons([otherClass], "pupil")).find((c) => c.matricule === p.matricule)!;
  assert.equal(coupon.code.length, 8);
  assert.ok([...coupon.code].every((c) => CODE_ALPHABET.includes(c)));
  // Typed as printed, in lower case and with spaces around the matricule.
  assert.deepEqual(
    await asPupil(` ${p.matricule.toLowerCase()} `, showCode(coupon.code).toLowerCase()),
    { signInName: p.matricule }
  );
  const user = await prisma.user.findUniqueOrThrow({ where: { studentId: p.id } });
  assert.equal(user.role, "eleve");
  assert.equal(user.email, null);
  assert.equal((await findAccountWithoutEmail(p.matricule.toLowerCase()))?.id, user.id);
  assert.deepEqual(await asPupil(p.matricule, coupon.code), { error: "used" });
  assert.equal((await getClassCodeRows(otherClass)).find((r) => r.studentId === p.id)?.pupil, "open");
  assert.ok(!(await takeCoupons([otherClass], "pupil")).some((c) => c.matricule === p.matricule));
  const log = await prisma.auditLog.findFirstOrThrow({ where: { actorUserId: user.id } });
  assert.equal(log.actorLabel, `${p.matricule} (eleve)`);
});

test("printing again gives the same codes", async () => {
  await Promise.all([pupil(), pupil()]);
  const codes = async () => (await takeCoupons([klass], "pupil")).map((c) => c.code);
  const first = await codes();
  assert.deepEqual(await codes(), first);
  assert.equal(new Set(first).size, first.length);
  const parents = (await takeCoupons([klass], "parent")).map((c) => c.code);
  assert.ok(parents.every((c) => !first.includes(c)));
});

test("a parent code never opens a pupil's account, nor the reverse", async () => {
  const p = await pupil();
  const parent = await renewCode(p.id, "parent");
  const own = await renewCode(p.id, "pupil");
  assert.deepEqual(await asPupil(p.matricule, parent), { error: "code" });
  assert.deepEqual(await asParent(p.matricule, own, newPhone()), { error: "code" });
  assert.equal(await users(p.id), 0);
});

test("one pupil's code does not open another's account", async () => {
  const [a, b] = [await pupil(), await pupil()];
  const code = await renewCode(a.id, "pupil");
  await renewCode(b.id, "pupil");
  assert.deepEqual(await asPupil(b.matricule, code), { error: "code" });
  assert.deepEqual(await asPupil("unknown", code), { error: "code" });
});

test("five wrong codes lock the right one for 15 minutes", async () => {
  const p = await pupil();
  const code = await renewCode(p.id, "pupil");
  for (let i = 0; i < 5; i++) {
    assert.deepEqual(await asPupil(p.matricule, "AAAAAAAA"), { error: "code" });
  }
  assert.deepEqual(await asPupil(p.matricule, code), { error: "code" });
  await prisma.accessCode.update({
    where: { studentId_kind: { studentId: p.id, kind: "pupil" } },
    data: { lockedUntil: new Date(Date.now() - 1000) },
  });
  assert.deepEqual(await asPupil(p.matricule, code), { signInName: p.matricule });
});

test("many guesses sent at once do not get past the limit", async () => {
  const p = await pupil();
  const code = await renewCode(p.id, "pupil");
  const results = await Promise.all([
    ...Array.from({ length: 9 }, () => asPupil(p.matricule, "AAAAAAAA")),
  ]);
  assert.ok(results.every((r) => "error" in r));
  assert.deepEqual(await asPupil(p.matricule, code), { error: "code" });
});

test("a code used twice at the same moment opens one account", async () => {
  const p = await pupil();
  const code = await renewCode(p.id, "pupil");
  const results = await Promise.all([asPupil(p.matricule, code), asPupil(p.matricule, code)]);
  assert.equal(results.filter((r) => "signInName" in r).length, 1);
  assert.equal(await users(p.id), 1);
});

test("a new code replaces a forgotten password and cancels the old code", async () => {
  const p = await pupil();
  const old = await renewCode(p.id, "pupil");
  const code = await renewCode(p.id, "pupil");
  assert.deepEqual(await asPupil(p.matricule, old), { error: "code" });
  await asPupil(p.matricule, code);
  const again = await renewCode(p.id, "pupil");
  assert.equal((await getClassCodeRows(klass)).find((r) => r.studentId === p.id)?.pupil, "open");
  const before = await prisma.user.findUniqueOrThrow({ where: { studentId: p.id } });
  // Given, but not used yet: the password still works.
  assert.ok(await bcrypt.compare(PASSWORD, before.passwordHash));
  await asPupil(p.matricule, again, { password: "Nouveau2027" });
  const now = await prisma.user.findUniqueOrThrow({ where: { studentId: p.id } });
  assert.equal(now.id, before.id);
  assert.ok(await bcrypt.compare("Nouveau2027", now.passwordHash));
});

test("a code does not open again an account closed by the school", async () => {
  const p = await pupil();
  await asPupil(p.matricule, await renewCode(p.id, "pupil"));
  await prisma.user.update({ where: { studentId: p.id }, data: { disabledAt: new Date() } });
  assert.deepEqual(await asPupil(p.matricule, await renewCode(p.id, "pupil")), { error: "closed" });
});

test("a pupil who has left cannot use a code", async () => {
  const p = await pupil();
  const code = await renewCode(p.id, "pupil");
  await prisma.enrollment.updateMany({ where: { studentId: p.id }, data: { status: "transferred" } });
  assert.deepEqual(await asPupil(p.matricule, code), { error: "code" });
});

test("an e-mail already used is refused, and the code stays good", async () => {
  const [a, b] = [await pupil(), await pupil()];
  const email = `${randomUUID()}@example.test`;
  await asPupil(a.matricule, await renewCode(a.id, "pupil"), { email });
  const code = await renewCode(b.id, "pupil");
  assert.deepEqual(await asPupil(b.matricule, code, { email }), { error: "email_taken" });
  assert.deepEqual(await asPupil(b.matricule, code), { signInName: b.matricule });
});

test("a parent is linked to the child, and signs in with their phone", async () => {
  const p = await pupil();
  const phone = newPhone();
  const result = await asParent(p.matricule, await renewCode(p.id, "parent"), phone);
  assert.ok("signInName" in result);
  const user = await findAccountWithoutEmail(phone.replace("+237 ", ""));
  assert.equal(user?.role, "parent");
  const link = await prisma.studentGuardian.findFirstOrThrow({ where: { studentId: p.id } });
  assert.equal(link.guardianId, user?.guardianId);
  assert.equal(link.relationship, "Mère");
});

test("a parent the school already knows keeps their record and other children", async () => {
  const phone = newPhone();
  const g = await prisma.guardian.create({
    data: { establishmentId: school, firstName: "Anne", lastName: "MBARGA", phone },
  });
  const [a] = [await pupil(klass, g.id), await pupil(klass, g.id)];
  await asParent(a.matricule, await renewCode(a.id, "parent"), phone.replace("+237", ""));
  const user = await prisma.user.findUniqueOrThrow({ where: { guardianId: g.id } });
  assert.equal(await prisma.studentGuardian.count({ where: { guardianId: user.guardianId! } }), 2);
});

test("a known number is never taken over without asking", async () => {
  const p = await pupil();
  const phone = newPhone();
  await asParent(p.matricule, await renewCode(p.id, "parent"), phone);
  const code = await renewCode(p.id, "parent");
  const next = { password: "Nouveau2027" };
  assert.deepEqual(await asParent(p.matricule, code, phone, next), { error: "phone_known" });
  assert.ok("signInName" in (await asParent(p.matricule, code, phone, { ...next, replace: true })));
  // Another child's code says nothing about that account.
  const q = await pupil();
  assert.deepEqual(
    await asParent(q.matricule, await renewCode(q.id, "parent"), phone, { replace: true }),
    { error: "phone_taken" }
  );
});

test("an account accepted by the administration is recognised by its number", async () => {
  const phone = newPhone();
  const g = await prisma.guardian.create({
    data: { establishmentId: school, firstName: "A", lastName: "B", phone },
  });
  const p = await pupil(klass, g.id);
  await prisma.user.create({
    data: { establishmentId: school, role: "parent", guardianId: g.id, email: `${randomUUID()}@example.test`, passwordHash: "x" },
  });
  assert.deepEqual(await asParent(p.matricule, await renewCode(p.id, "parent"), phone), { error: "phone_known" });
});

test("a parent adds a second child, once", async () => {
  const [a, b] = [await pupil(), await pupil()];
  const phone = newPhone();
  await asParent(a.matricule, await renewCode(a.id, "parent"), phone);
  const user = (await findAccountWithoutEmail(phone))!;
  const me = { ...profile("parent"), id: user.id, guardianId: user.guardianId! };
  const code = await renewCode(b.id, "parent");
  assert.deepEqual(await addChildWithCode(me, b.matricule, "AAAAAAAA"), { error: "code" });
  assert.deepEqual(await addChildWithCode(me, b.matricule, code), { success: true });
  assert.deepEqual(await addChildWithCode(me, b.matricule, await renewCode(b.id, "parent")), { error: "already_linked" });
  // They may now give that child a code, but not one for a parent.
  assert.ok(await findPupilForCode(me, b.id, "pupil"));
  assert.equal(await findPupilForCode(me, b.id, "parent"), null);
  assert.equal(await findPupilForCode(me, (await pupil()).id, "pupil"), null);
});

test("who may give codes", async () => {
  const [mine, others] = [await pupil(klass), await pupil(otherClass)];
  const main = profile("enseignant", { staffId: teacher });
  assert.ok(await findPupilForCode(main, mine.id, "parent"));
  assert.equal(await findPupilForCode(main, others.id, "pupil"), null);
  for (const role of ["super_admin", "direction", "censeur"] as const) {
    assert.ok(canGiveCodes(profile(role), { mainTeacherId: null }), role);
  }
  for (const role of ["enseignant", "eleve", "parent", "intendant", "inspecteur"] as const) {
    assert.ok(!canGiveCodes(profile(role), { mainTeacherId: null }), role);
  }
  assert.equal(
    await findPupilForCode({ ...profile("direction"), establishmentId: "elsewhere" }, mine.id, "pupil"),
    null
  );
});

test("the QR code carries the coupon, and forms refuse what is incomplete", () => {
  assert.deepEqual(readCouponHash(`#${couponHash("parent", "LM 1/2&3", "ABCDEFGH")}`), {
    kind: "parent", matricule: "LM 1/2&3", code: "ABCDEFGH",
  });
  assert.equal(readCouponHash(""), null);
  const good = { matricule: "A1", code: "abcd-efgh", password: PASSWORD, email: "" };
  assert.ok(pupilAccessSchema.safeParse(good).success);
  assert.ok(!pupilAccessSchema.safeParse({ ...good, code: "ABC" }).success);
  assert.ok(!pupilAccessSchema.safeParse({ ...good, password: "court" }).success);
  assert.ok(!parentAccessSchema.safeParse(good).success);
});
