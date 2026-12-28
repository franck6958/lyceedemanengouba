/*
 * What the bursar is told and what they write: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { assertRecipientsAllowed, getMessagingDirectory } from "@/lib/messaging";
import { getFeed, markFeedSeen } from "@/lib/notifications/feed";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase, emptyTestDatabase } from "@/lib/test-database";
import { noticeSchema } from "@/lib/validation/finance";
import { decideExpense, recordExpense, setExpenseThreshold } from "./expenses";
import { getNoticeHistory, getNoticeStudents, sendNotices } from "./notices";

assertTestDatabase();

let school: string;
let year: string;
let other: { bursar: SessionProfile; student: string };
const people = {} as Record<UserRole, SessionProfile>;
/** With an account, with nothing, with a guardian who has no account. */
let pupils: string[];

const person = async (
  establishmentId: string,
  role: UserRole,
  guardianId: string | null = null
): Promise<SessionProfile> => {
  const user = await prisma.user.create({
    data: {
      establishmentId, role, guardianId, passwordHash: "x",
      email: `${randomUUID()}@example.test`,
      notificationsSeenAt: new Date(0),
    },
  });
  return {
    id: user.id, email: user.email, establishmentId, role, sectionScope: null,
    staffId: null, studentId: null, guardianId, preferredLocale: "fr",
  };
};

async function newSchool(name: string) {
  const { id } = await prisma.establishment.create({ data: { name } });
  const { id: yearId } = await prisma.schoolYear.create({
    data: {
      establishmentId: id, label: "2026-2027", isCurrent: true,
      startDate: new Date("2026-09-01"), endDate: new Date("2027-07-15"),
    },
  });
  const section = await prisma.section.create({
    data: { establishmentId: id, code: "FR", nameFr: "Francophone", nameEn: "French" },
  });
  const level = await prisma.class.create({
    data: { establishmentId: id, schoolYearId: yearId, sectionId: section.id, name: "Tle C", level: "Tle" },
  });
  const pupil = async (lastName: string, guardianId?: string) => {
    const s = await prisma.student.create({
      data: {
        establishmentId: id, matricule: randomUUID(), firstName: "Élève", lastName,
        enrollments: { create: { classId: level.id, schoolYearId: yearId } },
        ...(guardianId && {
          guardians: { create: { guardianId, relationship: "parent" } },
        }),
      },
    });
    return s.id;
  };
  return { id, yearId, pupil };
}

before(async () => {
  await emptyTestDatabase();
  const main = await newSchool("Lycée test");
  school = main.id;
  year = main.yearId;
  const guardian = () =>
    prisma.guardian.create({
      data: { establishmentId: school, firstName: "P", lastName: "Parent" },
    });
  const [withAccount, without] = [await guardian(), await guardian()];
  for (const role of ["direction", "censeur", "enseignant", "eleve", "intendant"] as const) {
    people[role] = await person(school, role);
  }
  people.parent = await person(school, "parent", withAccount.id);
  pupils = [
    await main.pupil("AAA", withAccount.id),
    await main.pupil("BBB"),
    await main.pupil("CCC", without.id),
  ];
  const second = await newSchool("Autre lycée");
  other = {
    bursar: await person(second.id, "intendant"),
    student: await second.pupil("ZZZ"),
  };
});
after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("who may write to the bursar, and to whom the bursar writes", async () => {
  const may = (from: UserRole, to: UserRole) =>
    assertRecipientsAllowed(people[from], [people[to].id]);
  for (const role of ["direction", "parent"] as const) {
    assert.ok(await may("intendant", role), `to ${role}`);
    assert.ok(await may(role, "intendant"), `from ${role}`);
  }
  for (const role of ["censeur", "enseignant", "eleve"] as const) {
    assert.ok(!(await may("intendant", role)), `to ${role}`);
    assert.ok(!(await may(role, "intendant")), `from ${role}`);
  }
  assert.ok(!(await assertRecipientsAllowed(people.intendant, [other.bursar.id])));
  // A teacher writes to the families of their classes only.
  assert.ok(!(await may("enseignant", "parent")), "no class");
  const { id: staffId } = await prisma.staff.create({
    data: { establishmentId: school, firstName: "E", lastName: "Prof", position: "Enseignant" },
  });
  await prisma.class.updateMany({
    where: { establishmentId: school }, data: { mainTeacherId: staffId },
  });
  const teacher = { ...people.enseignant, staffId };
  assert.ok(await assertRecipientsAllowed(teacher, [people.parent.id]), "their class");
  assert.ok(await assertRecipientsAllowed(teacher, [people.direction.id]), "a colleague");
  // As before for the others.
  assert.ok(await may("eleve", "enseignant"));
  assert.ok(!(await may("eleve", "parent")));
  const roles = new Set((await getMessagingDirectory(people.intendant)).map((d) => d.role));
  assert.deepEqual([...roles].sort(), ["direction", "parent"]);
});

test("the bell gives the bursar the answers to their own requests", async () => {
  const spend = async (amount: number) => {
    const result = await recordExpense(
      people.intendant,
      {
        expense: {
          category: "supplies", beneficiary: `Fournisseur ${amount}`,
          reason: "Craies et registres", amount, method: "cash",
        },
        request_key: randomUUID(),
        again: true,
      },
      { name: "f.pdf", mime: "application/pdf", data: new Uint8Array(Buffer.from("%PDF-1.4")) }
    );
    assert.ok("expense" in result && result.expense);
    return result.expense.id;
  };
  const [yes, no] = [await spend(1000), await spend(2000)];
  await spend(3000);
  assert.equal((await getFeed(people.intendant)).unread, 0, "nothing answered yet");
  await decideExpense(people.direction, { request_id: yes, accept: true });
  await decideExpense(people.direction, { request_id: no, accept: false, note: "Trop cher" });
  await setExpenseThreshold(people.direction, 25_000);
  await setExpenseThreshold(people.direction, null);

  const feed = await getFeed(people.intendant);
  assert.equal(feed.unread, 4);
  const refused = feed.items.find((i) => i.kind === "expense_refused")!;
  assert.match(refused.title, /Fournisseur 2000/);
  assert.match(refused.text, /Trop cher/);
  assert.equal(feed.items.filter((i) => i.kind === "expense_accepted").length, 1);
  assert.deepEqual(
    feed.items.filter((i) => i.kind === "expense_threshold").map((i) => i.threshold),
    [null, 25_000]
  );
  for (const role of ["enseignant", "censeur", "parent"] as const) {
    const { items } = await getFeed(people[role]);
    assert.ok(!items.some((i) => /expense|cancellation/.test(i.kind)), role);
  }
  assert.equal((await getFeed(other.bursar)).items.length, 0);
  await markFeedSeen(people.intendant, new Date());
  assert.equal((await getFeed(people.intendant)).unread, 0);
});

test("a message to families: once each, counted honestly, in this school only", async () => {
  const values = {
    batch: randomUUID(), subject: "Concours ENS", message: "Inscriptions jusqu'au 15 janvier.",
    student_ids: [...pupils, other.student],
  };
  const result = await sendNotices(people.intendant, values);
  assert.deepEqual(result, { sent: 1, unreached: 2, skipped: 0 });
  assert.equal(await prisma.notification.count({ where: { studentId: other.student } }), 0);

  const again = await sendNotices(people.intendant, values);
  assert.deepEqual(again, { sent: 0, unreached: 0, skipped: 3 });

  const { items } = await getFeed(people.parent);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, "family_notice");
  assert.equal(items[0].title, "Concours ENS — AAA Élève");
  assert.equal(items[0].text, values.message);
  assert.equal(items[0].href, "/me/notifications");

  const [entry, ...rest] = await getNoticeHistory(school, 10);
  assert.equal(rest.length, 0);
  assert.equal(entry.subject, "Concours ENS");
  assert.deepEqual([entry.total, entry.reached], [3, 1]);
  assert.ok(entry.by && !entry.by.includes("("), String(entry.by));
  assert.equal((await getNoticeHistory(other.bursar.establishmentId, 10)).length, 0);
});

test("a pupil nobody can be reached for is shown as such", async () => {
  const students = await getNoticeStudents(school, year);
  assert.deepEqual(students.map((s) => s.reachable), [true, false, false]);
});

test("a text with a gap left to fill does not leave", () => {
  const ok = {
    batch: randomUUID(), subject: "Concours ENS", message: "Avant le 15 janvier.", student_ids: ["a"],
  };
  assert.ok(noticeSchema.safeParse(ok).success);
  assert.ok(!noticeSchema.safeParse({ ...ok, message: "Avant le [date limite]." }).success);
  assert.ok(!noticeSchema.safeParse({ ...ok, subject: "Concours [nom]" }).success);
  assert.ok(!noticeSchema.safeParse({ ...ok, student_ids: Array(11).fill("a") }).success);
});
