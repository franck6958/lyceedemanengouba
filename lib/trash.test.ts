/*
 * What goes to the trash comes back whole, on a real database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { schoolToday } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import { emptyTestDatabase } from "@/lib/test-database";
import {
  eraseExpired,
  eraseItem,
  hasFinancialEntries,
  listTrash,
  restoreItem,
  trashAnnouncement,
  trashEvent,
  trashHoliday,
  trashInstallment,
  trashLesson,
  trashLessonDraft,
  trashStudent,
  trashUser,
} from "./trash";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}

let school: string;
let year: string;
let section: string;
let klass: string;
let subject: string;
let term: string;
const people: Record<string, SessionProfile> = {};
const DAY = 24 * 60 * 60 * 1000;

async function person(role: UserRole, name: string, links = {}) {
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${name}-${randomUUID()}@example.test`,
      passwordHash: "hash",
      role,
      ...links,
    },
  });
  return (people[name] = user as unknown as SessionProfile);
}

/** Everything in the database but the trash and the audit entries it adds. */
async function snapshot() {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT relname AS name FROM pg_class
    WHERE relkind = 'r' AND relnamespace = current_schema()::regnamespace
      AND relname NOT IN ('TrashItem', 'TrashRow', '_prisma_migrations')
    ORDER BY relname`;
  const all: Record<string, unknown[]> = {};
  for (const { name } of tables) {
    const rows = await prisma.$queryRawUnsafe<{ row: unknown }[]>(
      `SELECT to_jsonb(t) AS row FROM "${name}" t ORDER BY to_jsonb(t)::text`
    );
    if (rows.length) all[name] = rows.map((r) => r.row);
  }
  return all;
}

const inTrash = async (entityId: string) =>
  (await prisma.trashItem.findFirstOrThrow({ where: { entityId } })).id;

async function newStudent(name: string) {
  const student = await prisma.student.create({
    data: {
      establishmentId: school,
      matricule: `M-${randomUUID()}`,
      firstName: name,
      lastName: "TEST",
      gender: "F",
      dob: new Date("2012-03-04"),
      enrollments: { create: { classId: klass, schoolYearId: year } },
    },
  });
  return student.id;
}

const conversation = (from: string, to: string) =>
  prisma.thread.create({
    data: {
      establishmentId: school,
      subject: "Bonjour",
      createdById: people[from].id,
      participants: {
        create: [{ userId: people[from].id }, { userId: people[to].id }],
      },
      messages: {
        create: [
          { authorId: people[from].id, body: "Un" },
          { authorId: people[to].id, body: "Deux" },
        ],
      },
    },
  });

before(async () => {
  school = (await prisma.establishment.create({ data: { name: "Lycée test" } })).id;
  year = (
    await prisma.schoolYear.create({
      data: {
        establishmentId: school,
        label: "2026-2027",
        startDate: new Date("2026-09-01"),
        endDate: new Date("2027-07-15"),
        isCurrent: true,
      },
    })
  ).id;
  section = (
    await prisma.section.create({
      data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
    })
  ).id;
  const base = { establishmentId: school, sectionId: section };
  klass = (
    await prisma.class.create({
      data: { ...base, schoolYearId: year, name: "3e A", level: "3e" },
    })
  ).id;
  subject = (
    await prisma.subject.create({
      data: { ...base, nameFr: "Maths", nameEn: "Maths" },
    })
  ).id;
  term = (
    await prisma.term.create({
      data: { schoolYearId: year, sectionId: section, name: "T1", order: 1 },
    })
  ).id;
  await person("super_admin", "admin");
  await person("direction", "principal");
  await person("censeur", "censor");
  await person("enseignant", "teacher");
});

after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

test("a student comes back with grades, photo, family and account", async () => {
  const id = await newStudent("Complete");
  await person("eleve", "pupil", { studentId: id });
  const guardian = await prisma.guardian.create({
    data: { establishmentId: school, firstName: "G", lastName: "TEST" },
  });
  await prisma.studentGuardian.create({
    data: { studentId: id, guardianId: guardian.id, relationship: "mother" },
  });
  await prisma.studentPhoto.create({
    data: { studentId: id, data: Buffer.from([255, 216, 0, 1, 92, 39]) },
  });
  const sequence = await prisma.sequence.create({
    data: { termId: term, name: "S1", order: 1 },
  });
  await prisma.grade.create({
    data: {
      studentId: id,
      subjectId: subject,
      classId: klass,
      sequenceId: sequence.id,
      score: "13.75",
    },
  });
  await prisma.attendanceRecord.create({
    data: { studentId: id, classId: klass, date: new Date("2026-12-07"), present: true },
  });
  await prisma.notification.create({
    data: {
      establishmentId: school,
      studentId: id,
      event: "absence_recorded",
      channel: "email",
      subject: "S",
      body: "Il a dit : « d'accord »\n\\ \"fin\"",
    },
  });

  const before = await snapshot();
  assert.equal(await trashStudent(people.principal, id), true);
  assert.equal(await prisma.student.count({ where: { id } }), 0);
  assert.equal(await trashStudent(people.principal, id), false);

  const [listed] = await listTrash(people.principal);
  assert.equal(listed.daysLeft, null, "grades keep it for good");
  assert.match(listed.detail!, /^M-.* · 3e A$/);

  assert.ok("item" in (await restoreItem(people.principal, listed.id)));
  assert.deepEqual(await snapshot(), before);
  assert.equal(await prisma.trashItem.count(), 0);
  assert.equal(await prisma.trashRow.count(), 0);
});

test("a student with a payment is never deleted, by the trash or otherwise", async () => {
  const id = await newStudent("Payer");
  await prisma.payment.create({
    data: {
      establishmentId: school,
      cashDay: new Date("2026-12-07"),
      studentId: id,
      schoolYearId: year,
      amount: 12500,
      method: "cash",
      receiptNumber: randomUUID(),
    },
  });
  const before = await snapshot();
  assert.equal(await hasFinancialEntries(id), true);
  await assert.rejects(trashStudent(people.admin, id));
  await assert.rejects(prisma.student.delete({ where: { id } }));
  assert.deepEqual(await snapshot(), before);
});

test("two people of one conversation come back, whatever the order", async () => {
  for (const order of [
    ["a", "b"],
    ["b", "a"],
  ]) {
    await person("enseignant", "a");
    await person("enseignant", "b");
    await conversation("a", "b");
    await conversation("b", "a");
    await prisma.auditLog.create({
      data: {
        establishmentId: school,
        actorUserId: people.a.id,
        action: "create",
        entityType: "x",
      },
    });
    await prisma.secondFactor.create({
      data: { userId: people.a.id, secret: "sealed", enabledAt: new Date(), lastStep: 7 },
    });
    await prisma.recoveryCode.create({ data: { userId: people.a.id, codeHash: "hash" } });
    const before = await snapshot();
    await trashUser(people.admin, people.a.id);
    await trashUser(people.admin, people.b.id);
    for (const name of order) {
      const result = await restoreItem(people.admin, await inTrash(people[name].id));
      assert.ok("item" in result);
    }
    assert.deepEqual(await snapshot(), before);
    // Coming back does not open the account wider than before.
    const factor = await prisma.secondFactor.findUnique({ where: { userId: people.a.id } });
    assert.equal(factor?.lastStep, 7);
    assert.ok(factor.enabledAt);
    assert.equal(await prisma.recoveryCode.count({ where: { userId: people.a.id } }), 1);
  }
});

test("an account and its student come back linked, whatever the order", async () => {
  for (const deletedFirst of ["user", "student"]) {
    for (const restoredFirst of ["user", "student"]) {
      const id = await newStudent("Linked");
      const user = await person("eleve", "linked", { studentId: id });
      const before = await snapshot();
      const steps = {
        user: () => trashUser(people.admin, user.id),
        student: () => trashStudent(people.admin, id),
      };
      const ids = { user: user.id, student: id };
      const other = { user: "student", student: "user" } as const;
      const first = deletedFirst as "user" | "student";
      await steps[first]();
      await steps[other[first]]();
      const back = restoredFirst as "user" | "student";
      await restoreItem(people.admin, await inTrash(ids[back]));
      await restoreItem(people.admin, await inTrash(ids[other[back]]));
      assert.deepEqual(await snapshot(), before, `${first} deleted, ${back} restored`);
    }
  }
});

test("a student whose class was deleted comes back without it", async () => {
  const other = await prisma.class.create({
    data: {
      establishmentId: school,
      sectionId: section,
      schoolYearId: year,
      name: "3e Z",
      level: "3e",
    },
  });
  const id = await newStudent("Classless");
  await prisma.enrollment.updateMany({
    where: { studentId: id },
    data: { classId: other.id },
  });
  await trashStudent(people.admin, id);
  await prisma.class.delete({ where: { id: other.id } });
  assert.ok("item" in (await restoreItem(people.admin, await inTrash(id))));
  assert.equal(await prisma.student.count({ where: { id } }), 1);
  assert.equal(await prisma.enrollment.count({ where: { studentId: id } }), 0);
});

test("an e-mail or a matricule taken again is said, and nothing changes", async () => {
  const user = await person("enseignant", "taken");
  await trashUser(people.admin, user.id);
  await person("enseignant", "newcomer");
  await prisma.user.update({
    where: { id: people.newcomer.id },
    data: { email: user.email! },
  });
  const item = await inTrash(user.id);
  assert.deepEqual(await restoreItem(people.admin, item), { error: "email_taken" });
  assert.equal(await prisma.trashItem.count({ where: { id: item } }), 1);

  const id = await newStudent("Taken");
  const { matricule } = await prisma.student.findUniqueOrThrow({ where: { id } });
  await trashStudent(people.admin, id);
  const next = await newStudent("Next");
  await prisma.student.update({ where: { id: next }, data: { matricule } });
  assert.deepEqual(await restoreItem(people.admin, await inTrash(id)), {
    error: "matricule_taken",
  });

  const staff = await prisma.staff.create({
    data: { establishmentId: school, firstName: "S", lastName: "TEST", position: "P" },
  });
  const linked = await person("enseignant", "staffed", { staffId: staff.id });
  await trashUser(people.admin, linked.id);
  await person("enseignant", "successor", { staffId: staff.id });
  assert.deepEqual(await restoreItem(people.admin, await inTrash(linked.id)), {
    error: "already_linked",
  });
  await prisma.trashItem.deleteMany();
});

test("password codes and devices are not copied", async () => {
  const user = await person("enseignant", "secrets");
  await prisma.passwordReset.create({
    data: { userId: user.id, emailHash: "h", codeHash: "c", expiresAt: new Date() },
  });
  await prisma.pushSubscription.create({
    data: { userId: user.id, endpoint: randomUUID(), p256dh: "p", auth: "a" },
  });
  await trashUser(people.admin, user.id);
  const rows = await prisma.trashRow.findMany({ select: { table: true } });
  assert.deepEqual(rows, [{ table: "User" }]);
  await restoreItem(people.admin, await inTrash(user.id));
  assert.equal(await prisma.pushSubscription.count({ where: { userId: user.id } }), 0);
});

test("an announcement for a class that is gone does not come back for everyone", async () => {
  const other = await prisma.class.create({
    data: {
      establishmentId: school,
      sectionId: section,
      schoolYearId: year,
      name: "3e Y",
      level: "3e",
    },
  });
  const note = await prisma.announcement.create({
    data: { establishmentId: school, title: "T", body: "B", classId: other.id },
  });
  await trashAnnouncement(people.teacher, note.id);
  await prisma.class.delete({ where: { id: other.id } });
  assert.deepEqual(await restoreItem(people.teacher, await inTrash(note.id)), {
    error: "audience_gone",
  });
  await prisma.trashItem.deleteMany();
});

test("each role sees and does only what it may", async () => {
  const announce = async (by: string) => {
    const note = await prisma.announcement.create({
      data: { establishmentId: school, title: by, body: "B" },
    });
    await trashAnnouncement(people[by], note.id);
    return inTrash(note.id);
  };
  const byTeacher = await announce("teacher");
  const byCensor = await announce("censor");
  const student = await newStudent("Seen");
  await trashStudent(people.principal, student);
  const boss = await person("super_admin", "boss");
  await trashUser(people.admin, boss.id);
  const bossItem = await inTrash(boss.id);
  const titles = async (who: string) =>
    (await listTrash(people[who])).map((i) => i.title).sort();

  assert.equal((await titles("principal")).length, 4);
  assert.deepEqual(await titles("teacher"), ["teacher"]);
  assert.deepEqual(await titles("censor"), ["censor"]);
  assert.equal(
    (await listTrash(people.principal)).find((i) => i.kind === "student")?.daysLeft,
    30
  );

  assert.deepEqual(await restoreItem(people.teacher, byCensor), { error: "gone" });
  assert.deepEqual(await restoreItem(people.censor, bossItem), { error: "gone" });
  assert.deepEqual(await restoreItem(people.principal, bossItem), { error: "forbidden" });
  assert.deepEqual(await eraseItem(people.principal, bossItem), { error: "forbidden" });
  assert.deepEqual(await eraseItem(people.teacher, byTeacher), { error: "forbidden" });
  assert.deepEqual(await eraseItem(people.censor, await inTrash(student)), {
    error: "forbidden",
  });

  const elsewhere = await prisma.establishment.create({ data: { name: "Autre" } });
  const stranger = { ...people.admin, establishmentId: elsewhere.id };
  assert.deepEqual(await listTrash(stranger), []);
  assert.deepEqual(await restoreItem(stranger, byTeacher), { error: "gone" });
  assert.deepEqual(await eraseItem(stranger, byTeacher), { error: "gone" });
  await prisma.establishment.delete({ where: { id: elsewhere.id } });

  assert.ok("item" in (await restoreItem(people.teacher, byTeacher)));
  assert.ok("item" in (await eraseItem(people.principal, byCensor)));
  assert.deepEqual(await restoreItem(people.principal, byCensor), { error: "gone" });
  await prisma.trashItem.deleteMany();
});

test("after 30 days only what must be kept is left", async () => {
  const old = await newStudent("Old");
  const recent = await newStudent("Recent");
  const graded = await newStudent("Graded");
  const sequence = await prisma.sequence.create({
    data: { termId: term, name: "S2", order: 2 },
  });
  await prisma.grade.create({
    data: {
      studentId: graded,
      subjectId: subject,
      classId: klass,
      sequenceId: sequence.id,
      score: "10",
    },
  });
  for (const id of [old, recent, graded]) await trashStudent(people.admin, id);
  const age = (entityId: string, days: number) =>
    prisma.trashItem.updateMany({
      where: { entityId },
      data: { deletedAt: new Date(Date.now() - days * DAY) },
    });
  await age(old, 30.01);
  await age(recent, 29.5);
  await age(graded, 400);
  await eraseExpired();
  const left = await prisma.trashItem.findMany({ select: { entityId: true } });
  assert.deepEqual(left.map((i) => i.entityId).sort(), [recent, graded].sort());
  const log = await prisma.auditLog.findFirst({ where: { action: "purge" } });
  assert.equal(log?.entityId, old);
  const listed = await listTrash(people.admin);
  assert.deepEqual(listed.map((i) => i.daysLeft).sort(), [1, null]);
  await prisma.trashItem.deleteMany();
});

test("a draft of the lesson book comes back whole, unless its place is taken", async () => {
  const staff = await prisma.staff.create({
    data: { establishmentId: school, firstName: "D", lastName: "TEST", position: "P" },
  });
  const author = await person("enseignant", "author", { staffId: staff.id });
  const draft = (over = {}) =>
    prisma.lessonNote.create({
      data: {
        establishmentId: school,
        classId: klass,
        subjectId: subject,
        staffId: staff.id,
        date: new Date("2026-12-07"),
        startTime: "08:00",
        endTime: "10:00",
        lesson: "Pythagore",
        steps: { rule: "BC² = AB² + AC²" },
        clientId: randomUUID(),
        ...over,
      },
    });
  const note = await draft();
  await prisma.lessonRevision.create({
    data: { noteId: note.id, authorId: author.id, reason: "conflict", content: { lesson: "x" } },
  });

  const before = await snapshot();
  assert.equal(await trashLessonDraft(author, note.id), true);
  assert.equal(await prisma.lessonNote.count({ where: { id: note.id } }), 0);
  const [listed] = await listTrash(author);
  assert.equal(listed.title, "Maths · 3e A");
  assert.equal(listed.detail, "07/12/2026 · 08:00–10:00");
  assert.equal(listed.daysLeft, 30);
  assert.deepEqual(await listTrash(people.teacher), []);
  assert.deepEqual(await listTrash(people.censor), []);
  assert.equal((await listTrash(people.principal)).length, 1);
  assert.deepEqual(await restoreItem(people.teacher, listed.id), { error: "gone" });
  assert.ok("item" in (await restoreItem(author, listed.id)));
  assert.deepEqual(await snapshot(), before);

  await trashLessonDraft(author, note.id);
  const again = await draft();
  const item = await inTrash(note.id);
  assert.deepEqual(await restoreItem(author, item), { error: "lesson_taken" });
  await prisma.lessonNote.delete({ where: { id: again.id } });
  assert.ok("item" in (await restoreItem(author, item)));

  await prisma.lessonNote.update({ where: { id: note.id }, data: { status: "signed" } });
  assert.equal(await trashLessonDraft(author, note.id), false);
  assert.equal(await prisma.lessonNote.count({ where: { id: note.id } }), 1);

  const other = await prisma.class.create({
    data: {
      establishmentId: school,
      sectionId: section,
      schoolYearId: year,
      name: "3e X",
      level: "3e",
    },
  });
  const lost = await draft({ classId: other.id });
  await trashLessonDraft(author, lost.id);
  await prisma.class.delete({ where: { id: other.id } });
  assert.deepEqual(await restoreItem(author, await inTrash(lost.id)), {
    error: "class_gone",
  });
  await prisma.trashItem.deleteMany();
});

test("a lesson applies again from today, without counting its past twice", async () => {
  const staff = await prisma.staff.create({
    data: { establishmentId: school, firstName: "L", lastName: "TEST", position: "P" },
  });
  const slot = {
    establishmentId: school,
    classId: klass,
    subjectId: subject,
    dayOfWeek: 2,
    startTime: "08:00",
    endTime: "10:00",
  };
  const lesson = await prisma.lesson.create({
    data: { ...slot, staffId: staff.id, room: "B1", validFrom: null },
  });
  assert.equal(await trashLesson(people.principal, lesson.id), true);
  const today = new Date(schoolToday());
  const yesterday = new Date(today.getTime() - DAY);
  const past = await prisma.pastLesson.findMany({ where: { classId: klass } });
  assert.deepEqual(
    past.map((l) => [l.validFrom, l.validTo, l.staffId]),
    [[null, yesterday, staff.id]]
  );
  const [listed] = await listTrash(people.principal);
  assert.equal(listed.title, "Maths · 3e A");
  assert.equal(listed.detail, "mardi · 08:00–10:00");
  assert.deepEqual(await listTrash(people.censor), []);
  assert.deepEqual(await listTrash(people.teacher), []);

  const other = await prisma.lesson.create({
    data: { ...slot, startTime: "09:00", endTime: "11:00" },
  });
  assert.deepEqual(await restoreItem(people.principal, listed.id), { error: "slot_taken" });
  await prisma.lesson.delete({ where: { id: other.id } });
  assert.ok("item" in (await restoreItem(people.principal, listed.id)));
  assert.deepEqual(await prisma.lesson.findUnique({ where: { id: lesson.id } }), {
    ...lesson,
    validFrom: today,
  });
  assert.equal(await prisma.pastLesson.count({ where: { classId: klass } }), 1);

  // Deleted again the same day: it was not given in between.
  await trashLesson(people.principal, lesson.id);
  assert.equal(await prisma.pastLesson.count({ where: { classId: klass } }), 1);
  await prisma.trashItem.deleteMany();
});

test("a calendar date and a holiday come back, for those who manage them", async () => {
  const event = await prisma.schoolEvent.create({
    data: {
      establishmentId: school,
      kind: "exam",
      title: "Examen blanc",
      startDate: new Date("2027-02-01"),
      endDate: new Date("2027-02-03"),
      classId: klass,
    },
  });
  const holiday = await prisma.holiday.create({
    data: {
      establishmentId: school,
      name: "Fête",
      startDate: new Date("2027-02-11"),
      endDate: new Date("2027-02-11"),
    },
  });
  const before = await snapshot();
  assert.equal(await trashEvent(people.censor, event.id), true);
  assert.equal(await trashHoliday(people.principal, holiday.id), true);
  const seen = async (who: string) =>
    (await listTrash(people[who])).map((i) => `${i.title} · ${i.detail}`);
  const exam = "Examen blanc · 01/02/2027 – 03/02/2027 · 3e A";
  assert.deepEqual(await seen("principal"), ["Fête · 11/02/2027", exam]);
  assert.deepEqual(await seen("censor"), [exam]);
  assert.deepEqual(await seen("teacher"), []);
  const party = await inTrash(holiday.id);
  assert.deepEqual(await restoreItem(people.censor, party), { error: "gone" });
  assert.ok("item" in (await restoreItem(people.censor, await inTrash(event.id))));
  assert.ok("item" in (await restoreItem(people.principal, party)));
  assert.deepEqual(await snapshot(), before);
});

test("an instalment comes back once its student is there", async () => {
  const id = await newStudent("Fees");
  const installment = await prisma.feeInstallment.create({
    data: {
      establishmentId: school,
      studentId: id,
      schoolYearId: year,
      label: "Tranche 1",
      amount: 25000,
      dueDate: new Date("2027-01-15"),
    },
  });
  const before = await snapshot();
  assert.equal(await trashInstallment(people.principal, installment.id), true);
  const item = await inTrash(installment.id);
  const [listed] = await listTrash(people.principal);
  assert.equal(listed.title, "Tranche 1 · TEST Fees");
  assert.match(listed.detail!, /^25\s000 FCFA · 15\/01\/2027$/);
  // Amounts are not for them.
  assert.deepEqual(await listTrash(people.censor), []);
  assert.deepEqual(await restoreItem(people.censor, item), { error: "gone" });

  await trashStudent(people.principal, id);
  assert.deepEqual(await restoreItem(people.principal, item), { error: "student_gone" });
  await restoreItem(people.principal, await inTrash(id));
  assert.ok("item" in (await restoreItem(people.principal, item)));
  assert.deepEqual(await snapshot(), before);
});
