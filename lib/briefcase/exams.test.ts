/*
 * Who sees an exam, and when, on a real database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { listTrash, restoreItem, trashExam } from "@/lib/trash";
import type { ExamValues } from "@/lib/validation/briefcase";
import { getExam, getExams, getFamilyExam, getFamilyExams, getSentExamFor } from "./exam-queries";
import {
  addExamPage,
  createExam,
  examPageScope,
  noteReading,
  orderExamPages,
  removeExamPage,
  sendExam,
  updateExam,
} from "./exam-service";
import { MAX_EXAM_PAGES } from "./rules";
import { usedBytes } from "./service";
import { sweepFiles } from "./storage";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}

type Teacher = SessionProfile & { staffId: string };
let school: string;
let maths: string;
const classes: Record<string, string> = {};
const sequences: string[] = [];
const pupils: Record<string, string> = {};
const people: Record<string, SessionProfile> = {};
const teacher = () => people.teacher as Teacher;
const colleague = () => people.colleague as Teacher;

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(100).fill(7)]);
const A4 = { width: 1272, height: 1800 };
const ALL = { advice: "Refaites l'exercice 2", sendPaper: true, sendCorrection: true, sendGrades: true };
const dayFromNow = (days: number) =>
  new Date(Date.parse(schoolToday()) + days * 86_400_000).toISOString().slice(0, 10);

async function person(
  role: SessionProfile["role"],
  key: string,
  links: Partial<Pick<SessionProfile, "staffId" | "studentId" | "guardianId">> = {}
) {
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${key}-${randomUUID()}@example.test`,
      passwordHash: "x",
      role,
      ...links,
    },
  });
  people[key] = {
    id: user.id,
    email: user.email,
    establishmentId: school,
    role,
    sectionScope: null,
    staffId: null,
    studentId: null,
    guardianId: null,
    preferredLocale: "fr",
    ...links,
  };
}
/** A pupil, with a parent who has an account or not. */
async function pupil(key: string, classId: string, year: string, account = true) {
  const { id } = await prisma.student.create({
    data: {
      establishmentId: school,
      firstName: key,
      lastName: "TEST",
      matricule: randomUUID(),
      enrollments: { create: { classId, schoolYearId: year } },
    },
  });
  pupils[key] = id;
  const guardian = await prisma.guardian.create({
    data: {
      establishmentId: school,
      firstName: "P",
      lastName: key,
      phone: "0",
      students: { create: { studentId: id, relationship: "parent" } },
    },
  });
  if (account) await person("parent", `parent-${key}`, { guardianId: guardian.id });
}
const values = (change: Partial<ExamValues> = {}): ExamValues => ({
  title: "Évaluation 3",
  classId: classes["3e"],
  subjectId: maths,
  sequenceId: sequences[2],
  heldOn: dayFromNow(-1),
  ...change,
});
const page = (part: "paper" | "correction" | "marking", id: string = randomUUID()) => ({ id, part, ...A4 });
async function exam(change: Partial<ExamValues> = {}) {
  const made = await createExam(teacher(), values(change));
  assert.ok("id" in made);
  for (const part of ["paper", "paper", "correction", "marking"] as const) {
    assert.deepEqual(await addExamPage(teacher(), made.id, page(part), JPEG), { ok: true });
  }
  return made.id;
}
/** The pages of an exam this person may open. */
async function openable(profile: SessionProfile, examId: string) {
  const scope = await examPageScope(profile);
  return scope ? prisma.examPage.count({ where: { AND: [{ examId }, scope] } }) : 0;
}

before(async () => {
  school = (await prisma.establishment.create({ data: { name: "Lycée épreuves" } })).id;
  const year = (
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
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  });
  const base = { establishmentId: school, sectionId: section.id };
  for (const name of ["3e", "2C"]) {
    classes[name] = (
      await prisma.class.create({ data: { ...base, schoolYearId: year, name, level: name } })
    ).id;
  }
  maths = (await prisma.subject.create({ data: { ...base, nameFr: "Maths", nameEn: "Maths" } })).id;
  for (const order of [1, 2]) {
    const term = await prisma.term.create({
      data: { schoolYearId: year, sectionId: section.id, name: `Trimestre ${order}`, order },
    });
    for (const n of [1, 2]) {
      const name = `Évaluation ${(order - 1) * 2 + n}`;
      sequences.push(
        (await prisma.sequence.create({ data: { termId: term.id, name, order: n } })).id
      );
    }
  }
  for (const key of ["teacher", "colleague"]) {
    const { id } = await prisma.staff.create({
      data: { establishmentId: school, firstName: key, lastName: "TEST", position: "Enseignant" },
    });
    await person("enseignant", key, { staffId: id });
  }
  await person("direction", "direction");
  await prisma.staffAssignment.create({
    data: { staffId: teacher().staffId, classId: classes["3e"], subjectId: maths },
  });
  for (const key of ["a", "b", "c", "d"]) await pupil(key, classes["3e"], year);
  await pupil("alone", classes["3e"], year, false);
  await pupil("other", classes["2C"], year);
  await person("eleve", "pupil-a", { studentId: pupils.a });
  const grade = (key: string, sequence: number, score: number) =>
    prisma.grade.create({
      data: {
        studentId: pupils[key],
        subjectId: maths,
        classId: classes["3e"],
        sequenceId: sequences[sequence],
        score,
      },
    });
  await grade("a", 0, 9.5);
  await grade("a", 1, 11);
  await grade("a", 2, 13.5);
  await grade("a", 3, 4);
  for (const [key, score] of [["b", 10], ["c", 12], ["d", 11.5]] as const) await grade(key, 2, score);
});

after(async () => {
  await prisma.trashItem.deleteMany({ where: { establishmentId: school } });
  await prisma.exam.deleteMany({ where: { establishmentId: school } });
  await prisma.user.deleteMany({ where: { establishmentId: school } });
  await prisma.student.deleteMany({ where: { establishmentId: school } });
  await prisma.establishment.delete({ where: { id: school } });
  await prisma.$disconnect();
});

test("an exam is filed under the teacher's own class and an evaluation of it", async () => {
  assert.deepEqual(await createExam(teacher(), values({ classId: classes["2C"] })), { error: "invalid" });
  assert.deepEqual(await createExam(teacher(), values({ sequenceId: "nope" })), { error: "invalid" });
  assert.deepEqual(await createExam(colleague(), values()), { error: "invalid" });
});

test("nobody but its teacher sees an exam before it is sent", async () => {
  const id = await exam();
  assert.equal(await openable(teacher(), id), 4);
  for (const key of ["colleague", "direction", "parent-a", "pupil-a"]) {
    assert.equal(await openable(people[key], id), 0, key);
  }
  assert.equal(await getExam(colleague().staffId, id, "fr"), null);
  assert.equal(await getFamilyExam(pupils.a, id, "fr"), null);
  assert.deepEqual(await getFamilyExams(pupils.a, "fr"), []);
});

test("it cannot leave before its day, nor empty, nor by someone else", async () => {
  const coming = await exam({ heldOn: dayFromNow(1) });
  assert.deepEqual(await sendExam(teacher(), coming, ALL), { error: "too_early" });
  assert.equal(await openable(people["parent-a"], coming), 0);
  const id = await exam();
  assert.deepEqual(await sendExam(colleague(), id, ALL), { error: "gone" });
  const none = { ...ALL, sendPaper: false, sendCorrection: false, sendGrades: false };
  assert.deepEqual(await sendExam(teacher(), id, none), { error: "nothing_to_send" });
  const bare = await createExam(teacher(), values({ sequenceId: null }));
  assert.ok("id" in bare);
  assert.deepEqual(await sendExam(teacher(), bare.id, ALL), { error: "nothing_to_send" });
});

test("parents of the class see their own child's grade, and nobody else's", async () => {
  const id = await exam();
  assert.deepEqual(await sendExam(teacher(), id, ALL), { ok: true, first: true });
  const a = await getFamilyExam(pupils.a, id, "fr");
  assert.equal(a?.result?.score, 13.5);
  // The evaluation after this one does not show.
  assert.deepEqual(a?.result?.points.map((p) => p.score), [9.5, 11, 13.5]);
  assert.equal(a?.paper.length, 2);
  assert.equal(a?.correction.length, 2);
  assert.equal(a?.marking, true);
  // Four grades: the average would say too much about the three others.
  assert.equal(a?.result?.average, null);
  assert.equal((await getFamilyExam(pupils.alone, id, "fr"))?.result?.score, null);
  assert.equal(await openable(people["parent-a"], id), 4);
  for (const key of ["parent-other", "pupil-a", "direction", "colleague"]) {
    assert.equal(await openable(people[key], id), 0, key);
  }
  // Asking for another pupil in the address gives nothing.
  const own = [{ id: pupils.a }];
  assert.equal(await getSentExamFor(people["parent-a"], own, pupils.b, id, "fr"), null);
  assert.equal((await getSentExamFor(people["parent-a"], own, pupils.a, id, "fr"))?.studentId, pupils.a);
  assert.equal(await getSentExamFor(people["pupil-a"], own, pupils.a, id, "fr"), null);
});

test("the class average appears from five grades", async () => {
  const id = await exam();
  await sendExam(teacher(), id, ALL);
  const fifth = await prisma.grade.create({
    data: { studentId: pupils.alone, subjectId: maths, classId: classes["3e"], sequenceId: sequences[2], score: 8 },
  });
  assert.equal((await getFamilyExam(pupils.a, id, "fr"))?.result?.average, 11);
  await prisma.grade.delete({ where: { id: fifth.id } });
});

test("what the teacher holds back stays closed, even by its address", async () => {
  const id = await exam();
  await sendExam(teacher(), id, { ...ALL, sendCorrection: false, sendGrades: false });
  const seen = await getFamilyExam(pupils.a, id, "fr");
  assert.equal(seen?.correction.length, 0);
  assert.equal(seen?.result, null);
  assert.equal(await openable(people["parent-a"], id), 2);
  // Changed afterwards, without a second message.
  assert.deepEqual(await sendExam(teacher(), id, ALL), { ok: true, first: false });
  assert.equal(await openable(people["parent-a"], id), 4);
});

test("two sendings at once make one", async () => {
  const id = await exam();
  const results = await Promise.all([sendExam(teacher(), id, ALL), sendExam(teacher(), id, ALL)]);
  assert.equal(results.filter((r) => "first" in r && r.first).length, 1);
});

test("a family counts once it has opened the exam", async () => {
  const id = await exam();
  await noteReading(people["parent-a"], id, pupils.a);
  await sendExam(teacher(), id, ALL);
  await noteReading(people["parent-a"], id, pupils.b);
  await noteReading(people["pupil-a"], id, pupils.a);
  const card = async () => (await getExams(teacher().staffId, "fr")).find((e) => e.id === id)!;
  assert.deepEqual([(await card()).read, (await card()).families], [0, 4]);
  await noteReading(people["parent-a"], id, pupils.a);
  assert.equal((await card()).read, 1);
  const readers = (await getExam(teacher().staffId, id, "fr"))!.readers;
  assert.equal(readers.length, 5);
  assert.equal(readers.find((r) => r.id === pupils.alone)?.account, false);
});

test("once sent, only the title changes", async () => {
  const id = await exam();
  await sendExam(teacher(), id, ALL);
  assert.deepEqual(
    await updateExam(teacher(), id, values({ title: "Contrôle", sequenceId: null, heldOn: dayFromNow(5) })),
    { ok: true }
  );
  const kept = await prisma.exam.findUniqueOrThrow({ where: { id } });
  assert.equal(kept.title, "Contrôle");
  assert.equal(kept.sequenceId, sequences[2]);
  assert.equal(kept.heldOn.toISOString().slice(0, 10), dayFromNow(-1));
});

test("pages arrive once, keep their place and leave with their file", async () => {
  const made = await createExam(teacher(), values());
  assert.ok("id" in made);
  const { id } = made;
  const before = await usedBytes(teacher().staffId);
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  // Two at once, then one again: a phone that lost the answer sends it twice.
  await Promise.all(ids.map((x) => addExamPage(teacher(), id, page("paper", x), JPEG)));
  await orderExamPages(teacher(), id, "paper", ids);
  const bigger = new Uint8Array([...JPEG, 1, 2, 3]);
  assert.deepEqual(await addExamPage(teacher(), id, page("paper", ids[1]), bigger), { ok: true });
  const order = async () => (await getExam(teacher().staffId, id, "fr"))!.pages.paper.map((p) => p.id);
  assert.deepEqual(await order(), ids);
  assert.equal(await usedBytes(teacher().staffId), before + 3 * JPEG.length + 3);
  await orderExamPages(teacher(), id, "paper", [ids[2], ids[0], ids[1]]);
  assert.deepEqual(await order(), [ids[2], ids[0], ids[1]]);
  assert.deepEqual(await removeExamPage(colleague(), id, ids[0]), { error: "gone" });
  const { fileId } = await prisma.examPage.findUniqueOrThrow({ where: { id: ids[0] } });
  await removeExamPage(teacher(), id, ids[0]);
  assert.equal(await prisma.storedFile.count({ where: { id: fileId } }), 0);
  assert.deepEqual(await order(), [ids[2], ids[1]]);
  // The same page cannot be moved into another exam.
  const other = await createExam(teacher(), values());
  assert.ok("id" in other);
  assert.deepEqual(await addExamPage(teacher(), other.id, page("paper", ids[1]), JPEG), { error: "invalid" });
  assert.deepEqual(
    await addExamPage(teacher(), id, page("paper"), new Uint8Array([1, 2, 3, 4])),
    { error: "file_type" }
  );
});

test("an exam has a maximum number of pages", async () => {
  const made = await createExam(teacher(), values());
  assert.ok("id" in made);
  for (let i = 0; i < MAX_EXAM_PAGES; i++) {
    assert.deepEqual(await addExamPage(teacher(), made.id, page("paper"), JPEG), { ok: true });
  }
  assert.deepEqual(await addExamPage(teacher(), made.id, page("marking"), JPEG), { error: "too_many_pages" });
});

test("in the trash it is closed to parents and hidden from the direction; it comes back whole", async () => {
  const id = await exam();
  await sendExam(teacher(), id, ALL);
  await noteReading(people["parent-a"], id, pupils.a);
  assert.equal(await trashExam(colleague(), id), false);
  assert.equal(await trashExam(teacher(), id), true);
  assert.equal(await openable(people["parent-a"], id), 0);
  assert.equal((await listTrash(people.direction)).length, 0);
  const [item] = await listTrash(teacher());
  assert.equal(item.kind, "exam");
  // Its files outlive a sweep, even a late one.
  await prisma.$executeRaw`UPDATE "StoredFile" SET "createdAt" = now() - interval '3 days' WHERE "establishmentId" = ${school}`;
  await sweepFiles();
  assert.ok("item" in (await restoreItem(teacher(), item.id)));
  assert.equal(await openable(people["parent-a"], id), 4);
  const back = (await getExam(teacher().staffId, id, "fr"))!;
  assert.equal(back.read, 1);
  assert.equal(
    await prisma.storedFile.count({ where: { examPage: { examId: id } } }),
    4
  );
});
