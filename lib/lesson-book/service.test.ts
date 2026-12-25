/*
 * Rights and lock, on a real database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getMissedLessons, getRoll } from "./roll-call";
import { importSyllabus } from "./syllabus";
import type { SessionPayload, SessionValues } from "@/lib/validation/lesson-book";
import {
  addComment,
  archiveVersion,
  askCorrection,
  decideCorrection,
  deleteDraft,
  reviewSessions,
  saveSession,
} from "./service";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}

let school: string;
let values: SessionValues;
const people: Record<string, SessionProfile> = {};
const PAST = "2026-12-07";

async function person(role: SessionProfile["role"], key: string, withStaff = true) {
  const staff = withStaff
    ? await prisma.staff.create({
        data: { establishmentId: school, firstName: key, lastName: "TEST", position: role },
      })
    : null;
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${key}-${randomUUID()}@example.test`,
      passwordHash: "x",
      role,
      staffId: staff?.id,
    },
  });
  people[key] = {
    id: user.id,
    email: user.email,
    establishmentId: school,
    role,
    sectionScope: null,
    staffId: staff?.id ?? null,
    studentId: null,
    guardianId: null,
    preferredLocale: "fr",
  };
}

before(async () => {
  school = (await prisma.establishment.create({ data: { name: "Lycée test" } })).id;
  const year = await prisma.schoolYear.create({
    data: {
      establishmentId: school,
      label: "2026-2027",
      startDate: new Date("2026-09-01"),
      endDate: new Date("2027-07-15"),
      isCurrent: true,
    },
  });
  const section = await prisma.section.create({
    data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
  });
  const base = { establishmentId: school, sectionId: section.id };
  const klass = await prisma.class.create({
    data: { ...base, schoolYearId: year.id, name: "3e A", level: "3e" },
  });
  const subject = await prisma.subject.create({
    data: { ...base, nameFr: "Maths", nameEn: "Maths" },
  });
  await person("enseignant", "teacher");
  await person("enseignant", "colleague");
  await person("enseignant", "lead");
  await person("censeur", "censor");
  await person("direction", "principal");
  await person("super_admin", "admin");
  await person("inspecteur", "inspector", false);
  await person("parent", "parent", false);
  await prisma.staffAssignment.create({
    data: { staffId: people.teacher.staffId!, classId: klass.id, subjectId: subject.id },
  });
  await prisma.subjectLead.create({
    data: { staffId: people.lead.staffId!, subjectId: subject.id },
  });
  values = {
    classId: klass.id,
    subjectId: subject.id,
    date: PAST,
    startTime: "08:00",
    endTime: "10:00",
    enrolledCount: 50,
    absentCount: 2,
    sequenceId: null,
    syllabusLessonId: null,
    kind: "course",
    completed: false,
    context: "",
    expectedAction: "",
    resources: "",
    lesson: "Pythagore",
    steps: { rule: "BC² = AB² + AC²" },
    materials: "",
    homework: "",
    dueDate: "",
    observations: "",
    remediation: "",
  };
});
after(async () => {
  // Classes and subjects hold on to their section, so they go first.
  const where = { establishmentId: school };
  await prisma.lessonNote.deleteMany({ where });
  await prisma.class.deleteMany({ where });
  await prisma.subject.deleteMany({ where });
  await prisma.establishment.delete({ where: { id: school } });
  await prisma.$disconnect();
});

let hour = 0;
/** A new session, each on its own day so that none is another's twin. */
const payload = (extra: Partial<SessionPayload> = {}, v: Partial<SessionValues> = {}): SessionPayload => ({
  id: null,
  clientId: randomUUID(),
  mutationId: randomUUID(),
  baseVersion: 0,
  action: "draft",
  deviceAt: null,
  values: {
    ...values,
    date: new Date(Date.parse("2026-09-07") + hour++ * 86_400_000).toISOString().slice(0, 10),
    ...v,
  },
  ...extra,
});
async function make(action: "draft" | "sign" = "sign") {
  const p = payload({ action });
  const r = await saveSession(people.teacher, p);
  assert.ok("ok" in r, JSON.stringify(r));
  return { id: r.id, version: r.version, values: p.values };
}
const visa = async () => {
  const s = await make();
  const r = await reviewSessions(people.censor, [s], "visaed");
  assert.deepEqual(r, { ok: true, done: 1, skipped: 0 });
  return s;
};
const edit = (s: { id: string; version: number; values: SessionValues }, v: Partial<SessionValues>, extra: Partial<SessionPayload> = {}) =>
  payload({ id: s.id, baseVersion: s.version, action: "sign", ...extra }, { ...s.values, ...v });
const stored = (id: string) => prisma.lessonNote.findUniqueOrThrow({ where: { id } });

test("only a teacher assigned to the class writes in it", async () => {
  for (const key of ["colleague", "lead", "censor", "principal", "admin", "inspector", "parent"]) {
    assert.deepEqual(await saveSession(people[key], payload()), { error: "forbidden" }, key);
  }
});

test("nobody else changes, deletes or takes over a session", async () => {
  const s = await make("draft");
  for (const key of ["colleague", "lead", "censor", "principal", "admin"]) {
    assert.deepEqual(await saveSession(people[key], edit(s, { lesson: "x" })), { error: "forbidden" }, key);
    assert.deepEqual(await deleteDraft(people[key], s.id), { error: "forbidden" }, key);
  }
  assert.equal((await stored(s.id)).lesson, "Pythagore");
});

test("signing needs a content and a lesson that has started", async () => {
  assert.deepEqual(await saveSession(people.teacher, payload({ action: "sign" }, { lesson: "" })), { error: "empty" });
  assert.deepEqual(await saveSession(people.teacher, payload({ action: "sign" }, { date: "2099-01-05" })), { error: "too_early" });
  assert.deepEqual(await saveSession(people.teacher, payload({}, { homework: "Ex. 1", dueDate: "" })), { error: "invalid" });
});

test("a signed session is not deleted, nor turned back into a draft", async () => {
  const s = await make();
  assert.deepEqual(await deleteDraft(people.teacher, s.id), { error: "forbidden" });
  assert.deepEqual(await saveSession(people.teacher, edit(s, { lesson: "x" }, { action: "draft" })), { error: "already_signed" });
});

test("a change after signing keeps the former content", async () => {
  const s = await make();
  assert.ok("ok" in (await saveSession(people.teacher, edit(s, { lesson: "Thalès" }))));
  const [revision] = await prisma.lessonRevision.findMany({ where: { noteId: s.id } });
  assert.equal((revision.content as SessionValues).lesson, "Pythagore");
  assert.equal(revision.authorId, people.teacher.id);
});

test("only the censeur gives a visa", async () => {
  const s = await make();
  for (const key of ["teacher", "lead", "principal", "admin", "inspector"]) {
    assert.deepEqual(await reviewSessions(people[key], [s], "visaed"), { error: "forbidden" }, key);
  }
  assert.equal((await stored(s.id)).status, "signed");
});

test("the censeur does not visa their own session", async () => {
  const s = await make();
  await prisma.lessonNote.update({ where: { id: s.id }, data: { staffId: people.censor.staffId } });
  assert.deepEqual(await reviewSessions(people.censor, [s], "visaed"), { ok: true, done: 0, skipped: 1 });
});

test("a batch leaves out drafts and what changed since it was read", async () => {
  const [a, b, draft] = [await make(), await make(), await make("draft")];
  await saveSession(people.teacher, edit(b, { lesson: "Changed" }));
  assert.deepEqual(await reviewSessions(people.censor, [a, b, draft], "visaed"), { ok: true, done: 1, skipped: 2 });
  assert.equal((await stored(b.id)).status, "signed");
});

test("a visaed session is locked", async () => {
  const s = await visa();
  assert.deepEqual(await saveSession(people.teacher, edit(s, { lesson: "x" })), { error: "locked", id: s.id });
  assert.deepEqual(await saveSession(people.teacher, edit(s, { lesson: "x" }, { overwrite: true })), { error: "locked", id: s.id });
  assert.deepEqual(await deleteDraft(people.teacher, s.id), { error: "forbidden" });
  assert.deepEqual(await reviewSessions(people.censor, [s], "returned", "Non"), { ok: true, done: 0, skipped: 1 });
  assert.equal((await stored(s.id)).lesson, "Pythagore");
});

test("a visa and a change at the same time: never both", async () => {
  for (let i = 0; i < 8; i++) {
    const s = await make();
    const [save, review] = await Promise.all([
      saveSession(people.teacher, edit(s, { lesson: "Race" })),
      reviewSessions(people.censor, [s], "visaed"),
    ]);
    const n = await stored(s.id);
    if (n.status === "visaed") {
      assert.equal(n.lesson, "Pythagore");
      assert.ok("error" in save);
    } else {
      assert.equal(n.lesson, "Race");
      assert.deepEqual(review, { ok: true, done: 0, skipped: 1 });
    }
  }
});

test("a return needs a remark and gives the draft back", async () => {
  const s = await make();
  assert.deepEqual(await reviewSessions(people.censor, [s], "returned", "  "), { error: "remark_required" });
  assert.ok("ok" in (await reviewSessions(people.censor, [s], "returned", "À préciser")));
  const n = await stored(s.id);
  assert.equal(n.status, "draft");
  assert.equal(n.signedAt, null);
});

test("a correction is traced, and applied only once accepted", async () => {
  const s = await visa();
  const next = { ...s.values, absentCount: 7 };
  assert.deepEqual(await askCorrection(people.teacher, s.id, "", next), { error: "reason_required" });
  assert.deepEqual(await askCorrection(people.colleague, s.id, "Erreur", next), { error: "forbidden" });
  assert.deepEqual(await askCorrection(people.teacher, s.id, "Erreur", s.values), { error: "unchanged" });
  assert.deepEqual(await askCorrection(people.teacher, s.id, "Erreur d'absents", next), { ok: true });
  assert.deepEqual(await askCorrection(people.teacher, s.id, "Encore", next), { error: "already_asked" });
  assert.equal((await stored(s.id)).absentCount, 2);

  const c = await prisma.lessonCorrection.findFirstOrThrow({ where: { noteId: s.id } });
  for (const key of ["teacher", "principal", "admin"]) {
    assert.deepEqual(await decideCorrection(people[key], c.id, true), { error: "forbidden" }, key);
  }
  assert.deepEqual(await decideCorrection(people.censor, c.id, true), { ok: true });
  const n = await stored(s.id);
  assert.equal(n.absentCount, 7);
  assert.equal(n.status, "visaed");
  const done = await prisma.lessonCorrection.findUniqueOrThrow({ where: { id: c.id } });
  assert.equal(done.authorId, people.teacher.id);
  assert.equal(done.reason, "Erreur d'absents");
  assert.equal((done.before as SessionValues).absentCount, 2);
  assert.equal(done.decidedById, people.censor.id);
  assert.ok(done.decidedAt);
});

test("a refused correction changes nothing", async () => {
  const s = await visa();
  await askCorrection(people.teacher, s.id, "Erreur", { ...s.values, lesson: "Autre" });
  const c = await prisma.lessonCorrection.findFirstOrThrow({ where: { noteId: s.id } });
  assert.deepEqual(await decideCorrection(people.censor, c.id, false), { ok: true });
  assert.equal((await stored(s.id)).lesson, "Pythagore");
});

test("only the lead of the subject comments, once it is signed", async () => {
  const draft = await make("draft");
  const s = await make();
  assert.deepEqual(await addComment(people.lead, draft.id, "Bien"), { error: "forbidden" });
  assert.deepEqual(await addComment(people.colleague, s.id, "Bien"), { error: "forbidden" });
  assert.deepEqual(await addComment(people.lead, s.id, "Bien"), { ok: true });
});

test("sending the same thing twice does it once", async () => {
  const p = payload({ action: "sign" });
  const [a, b] = await Promise.all([saveSession(people.teacher, p), saveSession(people.teacher, p)]);
  assert.ok("ok" in a && "ok" in b, JSON.stringify([a, b]));
  assert.equal(a.id, b.id);
  assert.equal(await prisma.lessonNote.count({ where: { clientId: p.clientId } }), 1);
});

test("two devices: conflict, then the choice, and nothing is lost", async () => {
  const s = await make("draft");
  assert.ok("ok" in (await saveSession(people.teacher, edit(s, { lesson: "Ordinateur" }, { action: "draft" }))));
  const phone = edit(s, { lesson: "Téléphone" });
  const r = await saveSession(people.teacher, phone);
  assert.ok("error" in r && r.error === "conflict");
  assert.equal(r.server.values.lesson, "Ordinateur");
  assert.deepEqual(await archiveVersion(people.teacher, s.id, phone.values), { ok: true });
  assert.deepEqual(await archiveVersion(people.colleague, s.id, phone.values), { error: "forbidden" });
  assert.ok("ok" in (await saveSession(people.teacher, { ...phone, mutationId: randomUUID(), baseVersion: r.server.version, overwrite: true })));
  const kept = (await prisma.lessonRevision.findMany({ where: { noteId: s.id } })).map((x) => (x.content as SessionValues).lesson);
  assert.deepEqual(kept.sort(), ["Ordinateur", "Téléphone"]);
});

test("the same lesson started on two devices is a conflict, not a duplicate", async () => {
  const p = payload();
  await saveSession(people.teacher, p);
  const r = await saveSession(people.teacher, { ...p, clientId: randomUUID(), mutationId: randomUUID() });
  assert.ok("error" in r && r.error === "conflict");
});

test("what pupils and parents get: signed sessions, without the staff's remarks", async () => {
  const { getClassLessons } = await import("./portal");
  const p = payload({ action: "sign" }, { observations: "SECRET", remediation: "SECRET" });
  await saveSession(people.teacher, p);
  await saveSession(people.teacher, payload({}, { lesson: "BROUILLON" }));
  const text = JSON.stringify(await getClassLessons(values.classId, "fr", 100));
  assert.ok(text.includes("Pythagore"));
  assert.ok(!text.includes("SECRET") && !text.includes("BROUILLON"));
});

test("importing a syllabus again keeps the sessions on their lesson", async () => {
  const row = (number: number, title: string) => ({
    module: 1, moduleTitle: "Module fictif", situationFamily: "", number, title,
    isPractical: false, plannedHours: null, sequenceRank: null, plannedOn: "",
    context: "", expectedAction: "", resources: "",
  });
  const file = { subjectId: values.subjectId, level: "3e", entry: "life" as const, source: "" };
  assert.ok("ok" in (await importSyllabus(people.censor, { ...file, rows: [row(1, "A"), row(2, "B")] })));
  const lesson = await prisma.syllabusLesson.findFirstOrThrow({ where: { number: 1, module: { syllabus: { establishmentId: school } } } });
  assert.ok("ok" in (await saveSession(people.teacher, payload({ action: "sign" }, { syllabusLessonId: lesson.id, completed: true }))));
  await prisma.syllabus.updateMany({ where: { establishmentId: school }, data: { validatedAt: new Date() } });
  const without = await importSyllabus(people.censor, { ...file, rows: [row(2, "B")] });
  assert.ok("error" in without && without.error === "inUse" && without.numbers === "1");
  assert.ok("ok" in (await importSyllabus(people.censor, { ...file, rows: [row(1, "A corrigée")] })));
  const after = await prisma.syllabusLesson.findMany({ where: { module: { syllabus: { establishmentId: school } } }, include: { module: { include: { syllabus: true } } } });
  assert.deepEqual(after.map((l) => [l.id, l.title]), [[lesson.id, "A corrigée"]]);
  assert.equal(after[0].module.syllabus.validatedAt, null);
});

test("absents come from the roll call of the lesson, else from the day's", async () => {
  const { classId, subjectId } = values;
  const students = await Promise.all(
    [1, 2, 3].map((n) =>
      prisma.student.create({
        data: {
          establishmentId: school,
          matricule: `T${n}-${randomUUID()}`,
          firstName: `E${n}`,
          lastName: "TEST",
          dob: new Date("2012-01-01"),
          gender: "F",
        },
      })
    )
  );
  const absents = async (date: string, startTime: string, endTime: string) => {
    const roll = await getRoll(classId, { date, startTime, endTime });
    return roll && [roll.enrolled, roll.absent];
  };
  await prisma.attendanceRecord.createMany({
    data: ["2026-12-14", "2026-12-15"].flatMap((d) =>
      students.map((s, i) => ({
        classId, studentId: s.id, date: new Date(d), present: i > 0,
      }))
    ),
  });
  assert.deepEqual(await absents("2026-12-14", "08:00", "10:00"), [3, 1]);

  await prisma.lessonRollCall.create({
    data: {
      classId,
      subjectId,
      date: new Date("2026-12-15"),
      startTime: "08:00",
      endTime: "10:00",
      teacherId: people.teacher.staffId,
      teacherAbsent: true,
      takenByRole: "censeur",
      entries: {
        create: students.map((s, i) => ({ studentId: s.id, present: i > 1 })),
      },
    },
  });
  assert.deepEqual(await absents("2026-12-15", "08:00", "10:00"), [3, 2]);
  // Called that day, but not this lesson: unknown.
  assert.equal(await absents("2026-12-15", "10:00", "11:00"), null);

  const day = { from: "2026-12-14", to: "2026-12-15" };
  const missed = await getMissedLessons(school, day);
  const o = {
    classId,
    subjectId,
    staffId: people.teacher.staffId,
    date: "2026-12-15",
    startTime: "08:00",
    endTime: "10:00",
  };
  assert.equal(missed(o), true);
  assert.equal(missed({ ...o, date: "2026-12-14" }), false);
  assert.equal(missed({ ...o, startTime: "10:00", endTime: "11:00" }), false);
  assert.equal(missed({ ...o, staffId: people.colleague.staffId }), false);
});
