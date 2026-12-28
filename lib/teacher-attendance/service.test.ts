/*
 * Teachers' attendance on a real database: npm run test:db
 * Refuses to run anywhere but on a database whose name ends in "_test".
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import type { SessionProfile } from "@/lib/auth/session";
import { getMissedLessons } from "@/lib/lesson-book/roll-call";
import { prisma } from "@/lib/prisma";
import { fillCivilities } from "@/lib/staff-civility";
import { emptyTestDatabase } from "@/lib/test-database";
import { getBoard, getOwnExcuses, getPendingExcuses, getReport } from "./queries";
import { roomCode } from "./room-code";
import {
  announce,
  answer,
  approveCheckIn,
  changeLesson,
  checkIn,
  decide,
  explain,
  reportFromRollCall,
  restoreLesson,
  runDue,
  withdraw,
} from "./service";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("DATABASE_URL must name a database ending in _test");
}

const MONDAY = "2027-01-04";
const at = (time: string, date = MONDAY) => new Date(`${date}T${time}:00+01:00`);
const PROOF = { data: new Uint8Array([0xff, 0xd8, 0xff]), type: "image/jpeg" };
const SCHOOL = { latitude: 4.95, longitude: 9.93 };
const HERE = { ...SCHOOL, accuracy: 20 };

let school: string;
let classId: string;
let otherClassId: string;
let subjectId: string;
let sectionId: string;
let room: { id: string; codeVersion: number };
const people: Record<string, SessionProfile> = {};
let ref: { staffId: string; classId: string; date: string; startTime: string };

async function person(role: SessionProfile["role"], key: string, phone?: string) {
  const staff = await prisma.staff.create({
    data: {
      establishmentId: school,
      firstName: key,
      lastName: "TEST",
      position: role,
      civility: "M.",
      phone,
    },
  });
  const user = await prisma.user.create({
    data: {
      establishmentId: school,
      email: `${key}-${randomUUID()}@example.test`,
      passwordHash: "x",
      role,
      staffId: staff.id,
    },
  });
  people[key] = {
    id: user.id,
    email: user.email,
    establishmentId: school,
    role,
    sectionScope: null,
    staffId: staff.id,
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
  sectionId = (
    await prisma.section.create({
      data: { establishmentId: school, code: "FR", nameFr: "F", nameEn: "F" },
    })
  ).id;
  const base = { establishmentId: school, sectionId };
  const klass = (name: string) =>
    prisma.class.create({
      data: { ...base, schoolYearId: year.id, name, level: "3e" },
    });
  classId = (await klass("3e A")).id;
  otherClassId = (await klass("4e B")).id;
  subjectId = (
    await prisma.subject.create({
      data: { ...base, nameFr: "Mathématiques", nameEn: "Mathematics" },
    })
  ).id;
  await person("direction", "principal");
  await person("censeur", "censor");
  await person("enseignant", "teacher", "690000001");
  await person("enseignant", "colleague", "690000002");
  room = await prisma.room.create({
    data: { establishmentId: school, name: "Salle 12" },
  });
  const slot = {
    establishmentId: school,
    subjectId,
    dayOfWeek: 1,
    staffId: people.teacher.staffId,
  };
  await prisma.lesson.createMany({
    data: [
      // Two periods in a row: one lesson.
      { ...slot, classId, startTime: "08:00", endTime: "09:00", room: "salle 12" },
      { ...slot, classId, startTime: "09:00", endTime: "10:00", room: "salle 12" },
      { ...slot, classId: otherClassId, startTime: "10:00", endTime: "11:00" },
    ],
  });
  ref = { staffId: people.teacher.staffId!, classId, date: MONDAY, startTime: "08:00" };
  await prisma.teacherAttendanceSettings.create({ data: { establishmentId: school } });
});

beforeEach(async () => {
  await prisma.notification.deleteMany({ where: { establishmentId: school } });
  await prisma.$executeRaw`TRUNCATE "AuditLog"`;
  await prisma.teacherCheckIn.deleteMany({ where: { staff: { establishmentId: school } } });
  await prisma.teacherDevice.deleteMany({ where: { staff: { establishmentId: school } } });
  await prisma.teacherSession.deleteMany({ where: { establishmentId: school } });
  await prisma.teacherExcuse.deleteMany({ where: { establishmentId: school } });
  await prisma.lessonChange.deleteMany({ where: { establishmentId: school } });
  await prisma.lessonRollCall.deleteMany({ where: { classId } });
  await prisma.holiday.deleteMany({ where: { establishmentId: school } });
  await prisma.schoolEvent.deleteMany({ where: { establishmentId: school } });
  await prisma.teacherAttendanceSettings.update({
    where: { establishmentId: school },
    data: { mode: "live", since: at("00:00"), lastRunAt: null, ...SCHOOL, radius: 200 },
  });
});

after(async () => {
  await emptyTestDatabase();
  await prisma.$disconnect();
});

const run = (now: Date) => runDue(school, now, { force: true });
const session = (startTime = "08:00") =>
  prisma.teacherSession.findFirst({
    where: { staffId: people.teacher.staffId!, date: new Date(MONDAY), startTime },
  });
const sent = (event: string, channel = "app") =>
  prisma.notification.findMany({
    where: { establishmentId: school, event: event as never, channel: channel as never },
    include: { user: { select: { role: true } } },
    orderBy: { createdAt: "asc" },
  });
const scan = (time: string, over: object = {}) => {
  const now = at(time);
  return {
    id: randomUUID(),
    code: roomCode(room.id, room.codeVersion),
    scannedAt: now.toISOString(),
    sentAt: now.toISOString(),
    device: "phone-1",
    position: HERE,
    ...over,
  };
};

test("no check-in: alert, message, reminder, unjustified", async () => {
  await run(at("08:14"));
  assert.equal(await session(), null);

  await run(at("08:15"));
  assert.equal((await session())?.status, "to_confirm");
  assert.equal((await session())?.endTime, "10:00");
  const alerts = await sent("teacher_absence_alert");
  assert.deepEqual(alerts.map((a) => a.user?.role).sort(), ["censeur", "direction"]);
  for (const part of ["TEST teacher", "Mathématiques", "3e A", "04/01/2027", "08:00"]) {
    assert.ok(`${alerts[0].subject} ${alerts[0].body}`.includes(part), part);
  }
  assert.equal((await sent("teacher_absence_notice")).length, 0);

  // Again: nothing twice.
  await run(at("08:16"));
  assert.equal((await sent("teacher_absence_alert")).length, 2);

  await run(at("08:25"));
  const s = await session();
  assert.equal(s?.status, "awaiting");
  assert.equal(s?.confirmedById, null);
  assert.equal(s?.dueAt?.toISOString(), at("08:25", "2027-01-06").toISOString());
  const [notice] = await sent("teacher_absence_notice");
  assert.equal(notice.userId, people.teacher.id);
  assert.match(notice.body, /aucun pointage n'a été enregistré/);
  assert.equal((await sent("teacher_absence_notice", "sms")).length, 1);

  await run(at("08:24", "2027-01-05"));
  assert.equal((await sent("teacher_absence_reminder")).length, 0);
  await run(at("08:26", "2027-01-05"));
  await run(at("08:28", "2027-01-05"));
  assert.equal(
    (await sent("teacher_absence_reminder")).filter((n) => n.sessionId === s!.id).length,
    1
  );

  await run(at("08:26", "2027-01-06"));
  assert.equal((await session())?.status, "unjustified");
  const updates = (await sent("teacher_absence_update")).filter((n) => n.sessionId === s!.id);
  assert.deepEqual(updates.map((u) => u.user?.role).sort(), ["direction", "enseignant"]);
  const log = await prisma.auditLog.findMany({
    where: { entityId: s!.id },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(log.map((l) => l.action), [
    "missing",
    "confirm_by_delay",
    "remind",
    "deadline_passed",
  ]);
});

test("the letter of the administration, once someone has seen", async () => {
  await run(at("08:15"));
  const { answer: result } = await decide(people.censor, ref, { to: "absent" }, at("08:18"));
  assert.deepEqual(result, { ok: true });
  const [notice] = await sent("teacher_absence_notice");
  assert.equal(notice.subject, "Absence au cours du 04/01/2027");
  assert.equal(
    notice.body,
    "M. TEST teacher, votre absence au cours de Mathématiques, classe de 3e A, le 04/01/2027 de 08:00 à 10:00, a été constatée. Aucune justification n'a été reçue à ce jour. Merci de la transmettre à l'administration avant le 06/01/2027 à 08:18.\n\nL'Administration, Lycée test"
  );
  // The delay does not write a second time.
  await run(at("08:26"));
  assert.equal((await sent("teacher_absence_notice")).length, 1);
  assert.equal((await session())?.confirmedById, people.censor.id);
});

test("two lessons missed the same day: one SMS", async () => {
  await run(at("08:15"));
  await run(at("08:25"));
  await run(at("10:15"));
  await run(at("10:25"));
  assert.equal((await sent("teacher_absence_notice")).length, 2);
  assert.equal((await sent("teacher_absence_notice", "sms")).length, 1);
});

test("two runs at once do things once", async () => {
  await Promise.all([run(at("08:15")), run(at("08:15"))]);
  assert.equal((await sent("teacher_absence_alert")).length, 2);
  await Promise.all([run(at("08:25")), run(at("08:25"))]);
  assert.equal((await sent("teacher_absence_notice")).length, 1);
});

test("off and trial", async () => {
  const set = (mode: "off" | "trial") =>
    prisma.teacherAttendanceSettings.update({
      where: { establishmentId: school },
      data: { mode },
    });
  await set("off");
  await run(at("08:30"));
  assert.equal(await session(), null);
  await set("trial");
  await run(at("08:15"));
  await run(at("08:25"));
  await run(at("08:25", "2027-01-08"));
  assert.equal((await session())?.status, "awaiting");
  assert.equal((await sent("teacher_absence_alert")).length, 2);
  assert.equal((await sent("teacher_absence_notice")).length, 0);
  assert.equal((await sent("teacher_absence_notice", "sms")).length, 0);
});

test("followed: the others neither check in nor raise anything", async () => {
  const follow = (followedIds: string[]) =>
    prisma.teacherAttendanceSettings.update({
      where: { establishmentId: school },
      data: { followedIds },
    });
  try {
    await follow([people.colleague.staffId!]);
    await run(at("08:15"));
    await run(at("08:25"));
    assert.equal(await session(), null);
    assert.equal((await sent("teacher_absence_alert")).length, 0);
    const refused = await decide(people.censor, ref, { to: "absent" }, at("08:30"));
    assert.deepEqual(refused.answer, { error: "off" });
    await reportFromRollCall(people.colleague, ref, at("08:30"));
    assert.equal(await session(), null);
    assert.equal((await getBoard(people.principal, MONDAY, "fr", at("08:30"))).rows.length, 0);

    await follow([people.teacher.staffId!]);
    await run(at("08:31"));
    assert.equal((await session())?.status, "to_confirm");
    assert.ok((await getBoard(people.principal, MONDAY, "fr", at("08:32"))).rows.length > 0);
  } finally {
    await follow([]);
  }
});

test("holidays, exams, cancelled and moved lessons raise nothing", async () => {
  await prisma.holiday.create({
    data: {
      establishmentId: school,
      name: "Férié",
      startDate: new Date(MONDAY),
      endDate: new Date(MONDAY),
    },
  });
  await run(at("12:00"));
  assert.equal(await session(), null);
  await prisma.holiday.deleteMany({ where: { establishmentId: school } });

  await prisma.schoolEvent.create({
    data: {
      establishmentId: school,
      kind: "exam",
      title: "Séquence",
      startDate: new Date(MONDAY),
      endDate: new Date(MONDAY),
      classId,
    },
  });
  await run(at("09:00"));
  assert.equal(await session(), null);
  await prisma.schoolEvent.deleteMany({ where: { establishmentId: school } });

  const now = at("07:00");
  const cancel = await changeLesson(people.censor, ref, { move: null, reason: "Réunion" }, now);
  assert.deepEqual(cancel.answer, { ok: true });
  await run(at("09:00"));
  assert.equal(await session(), null);

  const change = await prisma.lessonChange.findFirstOrThrow({ where: { establishmentId: school } });
  assert.deepEqual(await restoreLesson(people.censor, change.id), { ok: true });
  const busy = await changeLesson(
    people.censor,
    ref,
    { move: { date: MONDAY, startTime: "10:30", endTime: "11:30", room: null }, reason: null },
    now
  );
  assert.deepEqual(busy.answer, { error: "busy" });
  await changeLesson(
    people.censor,
    ref,
    { move: { date: MONDAY, startTime: "14:00", endTime: "16:00", room: null }, reason: null },
    now
  );
  await run(at("09:00"));
  assert.equal(await session(), null);
  await run(at("14:15"));
  assert.equal((await session("14:00"))?.status, "to_confirm");
});

test("checking in: on time, late, twice", async () => {
  const first = await checkIn(people.teacher, scan("07:55"), at("07:55"));
  assert.equal(first.answer.status, "present");
  assert.ok("doubtful" in first.answer && !first.answer.doubtful);
  assert.equal(
    (await checkIn(people.teacher, scan("08:20"), at("08:20"))).answer.status,
    "already"
  );
  await run(at("08:30"));
  assert.equal((await sent("teacher_absence_alert")).length, 0);
  const late = await checkIn(
    people.teacher,
    scan("10:08", { device: "phone-1" }),
    at("10:08")
  );
  assert.equal(late.answer.status, "late");
  assert.equal((await session("10:00"))?.lateMinutes, 8);
});

test("a code scanned from elsewhere", async () => {
  const far = { latitude: 4.99, longitude: 9.93, accuracy: 15 };
  const refused = await checkIn(people.teacher, scan("08:00", { position: far }), at("08:00"));
  assert.equal(refused.answer.status, "far");
  assert.equal(await session(), null);
  const { staffId } = people.teacher;
  assert.equal(
    await prisma.teacherCheckIn.count({
      where: { staffId: staffId!, accepted: false },
    }),
    1
  );

  // Without a position, or from another phone: accepted, but to be looked at.
  await checkIn(people.teacher, scan("08:01"), at("08:01"));
  const other = await checkIn(
    people.teacher,
    scan("10:00", { position: null, device: "phone-2" }),
    at("10:00")
  );
  assert.ok("doubtful" in other.answer && other.answer.doubtful);
  const doubtful = await prisma.teacherCheckIn.findFirstOrThrow({
    where: { staffId: staffId!, doubts: { isEmpty: false } },
  });
  assert.deepEqual(doubtful.doubts.sort(), ["new_device", "no_position"]);
  assert.deepEqual(await approveCheckIn(people.teacher, doubtful.id), { error: "forbidden" });
  assert.deepEqual(await approveCheckIn(people.censor, doubtful.id), { ok: true });
  assert.equal(
    await prisma.teacherDevice.count({ where: { trustedAt: null, staffId: people.teacher.staffId! } }),
    0
  );
});

test("one phone for two teachers, a false code, an old one", async () => {
  await checkIn(people.teacher, scan("08:00"), at("08:00"));
  await prisma.lesson.create({
    data: {
      establishmentId: school,
      classId: otherClassId,
      subjectId,
      staffId: people.colleague.staffId,
      dayOfWeek: 1,
      startTime: "08:00",
      endTime: "09:00",
    },
  });
  const other = await checkIn(people.colleague, scan("08:02"), at("08:02"));
  assert.ok("doubtful" in other.answer && other.answer.doubtful);
  await prisma.lesson.deleteMany({ where: { staffId: people.colleague.staffId } });

  const forged = scan("10:00", { code: `${room.id}${"A".repeat(14)}` });
  assert.equal((await checkIn(people.teacher, forged, at("10:00"))).answer.status, "unknown_code");
  const old = scan("10:00", { code: roomCode(room.id, room.codeVersion + 1) });
  assert.equal((await checkIn(people.teacher, old, at("10:00"))).answer.status, "unknown_code");
});

test("a check-in kept offline corrects the absence and tells everyone", async () => {
  await run(at("08:15"));
  await run(at("08:25"));
  const kept = {
    ...scan("08:02"),
    sentAt: at("09:10").toISOString(),
  };
  const { answer: result } = await checkIn(people.teacher, kept, at("09:10"));
  assert.equal(result.status, "present");
  const s = await session();
  assert.equal(s?.status, "present");
  assert.equal(s?.dueAt, null);
  const updates = await sent("teacher_absence_update");
  assert.deepEqual(updates.map((u) => u.user?.role).sort(), [
    "censeur",
    "direction",
    "enseignant",
  ]);
  assert.equal((await sent("teacher_absence_update", "sms")).length, 1);
  // Sent twice: the network left before the answer.
  assert.equal((await checkIn(people.teacher, kept, at("09:11"))).answer.status, "already");
  assert.equal((await sent("teacher_absence_update")).length, 3);
  // No reminder, no deadline any more.
  await run(at("08:30", "2027-01-07"));
  assert.equal((await session())?.status, "present");
});

test("the discipline office corrects; rights and limits", async () => {
  await run(at("08:15"));
  const say = (who: string, d: Parameters<typeof decide>[2], time = "08:20") =>
    decide(people[who], ref, d, at(time)).then((r) => r.answer);
  assert.deepEqual(await say("teacher", { to: "present" }), { error: "forbidden" });
  assert.deepEqual(await say("censor", { to: "cancelled" }), { error: "note_required" });
  assert.deepEqual(await say("censor", { to: "late", lateMinutes: 17 }), { ok: true });
  assert.equal((await session())?.lateMinutes, 17);
  // The one who corrected is not told; the principal is.
  assert.deepEqual(
    (await sent("teacher_absence_update")).map((u) => u.user?.role),
    ["direction"]
  );
  assert.deepEqual(
    (
      await decide(people.censor, { ...ref, classId: otherClassId, startTime: "10:00" }, { to: "present" }, at("08:20"))
    ).answer,
    { error: "too_early" }
  );
  // Absent after all, and present again: a letter each time it changes.
  assert.deepEqual(await say("censor", { to: "absent" }, "08:30"), { ok: true });
  assert.ok((await session())?.dueAt);
  assert.deepEqual(await say("censor", { to: "absent" }, "08:31"), { error: "changed" });
  // Another school sees nothing.
  const stranger = { ...people.censor, establishmentId: "other" };
  assert.ok("error" in (await decide(stranger, ref, { to: "present" }, at("08:32")).catch(() => ({ answer: { error: "x" } }))).answer);
});

test("nobody decides on their own lessons", async () => {
  const self = { ...people.censor, staffId: people.teacher.staffId };
  await run(at("08:15"));
  assert.deepEqual((await decide(self, ref, { to: "present" }, at("08:20"))).answer, {
    error: "own",
  });
});

test("an explanation: examined, refused, sent again, accepted", async () => {
  await run(at("08:15"));
  await run(at("08:25"));
  const id = (await session())!.id;
  const given = { reason: "illness" as const, comment: null, proof: PROOF };
  assert.deepEqual(
    (await explain(people.teacher, [id], { ...given, proof: null })).answer,
    { error: "proof_required" }
  );
  assert.deepEqual((await explain(people.colleague, [id], given)).answer, { error: "changed" });
  await explain(people.teacher, [id], given, at("12:00"));
  assert.equal((await session())?.status, "under_review");
  assert.equal((await sent("teacher_excuse_received")).length, 1);
  // The deadline no longer applies.
  await run(at("09:00", "2027-01-07"));
  assert.equal((await session())?.status, "under_review");
  // From now on it is the administration's.
  assert.deepEqual((await decide(people.censor, ref, { to: "present" }, at("13:00"))).answer, {
    error: "settled",
  });

  const [pending] = await getPendingExcuses(people.principal, "fr");
  assert.equal(pending.lessons.length, 1);
  assert.deepEqual(
    (await answer(people.censor, pending.id, { accepted: true, reply: null })).answer,
    { error: "forbidden" }
  );
  assert.deepEqual(
    (await answer(people.principal, pending.id, { accepted: false, reply: null })).answer,
    { error: "reply_required" }
  );
  await answer(people.principal, pending.id, { accepted: false, reply: "Illisible" });
  assert.equal((await session())?.status, "unjustified");
  assert.match((await sent("teacher_excuse_answered"))[0].body, /Illisible/);
  assert.deepEqual(
    (await answer(people.principal, pending.id, { accepted: true, reply: null })).answer,
    { error: "changed" }
  );

  await explain(people.teacher, [id], given);
  const [again] = await getPendingExcuses(people.principal, "fr");
  await answer(people.principal, again.id, { accepted: true, reply: null });
  assert.equal((await session())?.status, "justified");
  assert.equal((await getOwnExcuses(people.teacher, "fr")).length, 2);
});

test("absences announced beforehand", async () => {
  const given = { reason: "official" as const, comment: null, proof: null };
  const period = { startsAt: at("07:00"), endsAt: at("10:00") };
  const early = at("12:00", "2027-01-03");
  assert.deepEqual((await announce(people.teacher, period, given, at("08:00"))).answer, {
    error: "past",
  });
  await announce(people.teacher, period, given, early);
  // Nobody has answered: the school is told, the teacher is left alone.
  await run(at("08:15"));
  await run(at("08:30"));
  assert.equal((await session())?.status, "under_review");
  assert.match((await sent("teacher_absence_alert"))[0].body, /annoncée/);
  assert.equal((await sent("teacher_absence_notice")).length, 0);
  const [e] = await getPendingExcuses(people.principal, "fr");
  await answer(people.principal, e.id, { accepted: true, reply: null });
  assert.equal((await session())?.status, "justified");
  assert.deepEqual(await withdraw(people.teacher, e.id), { error: "changed" });

  // Allowed in advance: no alert either.
  await prisma.teacherSession.deleteMany({ where: { establishmentId: school } });
  await prisma.notification.deleteMany({ where: { establishmentId: school } });
  await run(at("08:15"));
  assert.equal((await session())?.status, "justified");
  assert.equal((await sent("teacher_absence_alert")).length, 0);
});

test("refused in advance: the usual course", async () => {
  await announce(
    people.teacher,
    { startsAt: at("07:00"), endsAt: at("12:00") },
    { reason: "other", comment: null, proof: null },
    at("12:00", "2027-01-03")
  );
  const [e] = await getPendingExcuses(people.principal, "fr");
  await answer(people.principal, e.id, { accepted: false, reply: "Examens" });
  await run(at("08:15"));
  assert.equal((await session())?.status, "to_confirm");
});

test("the roll call and the lesson book agree with it", async () => {
  const call = await prisma.lessonRollCall.create({
    data: {
      classId,
      date: new Date(MONDAY),
      startTime: "08:00",
      endTime: "10:00",
      teacherId: people.teacher.staffId,
      teacherAbsent: true,
      takenByRole: "enseignant",
    },
  });
  await reportFromRollCall(people.colleague, ref, at("08:05"));
  assert.equal((await session())?.status, "to_confirm");
  await reportFromRollCall(people.censor, ref, at("08:06"));
  assert.equal((await session())?.status, "awaiting");
  await decide(people.censor, ref, { to: "present" }, at("08:10"));
  assert.equal(
    (await prisma.lessonRollCall.findUniqueOrThrow({ where: { id: call.id } })).teacherAbsent,
    false
  );
  await prisma.lessonRollCall.deleteMany({ where: { classId } });
  await decide(people.censor, ref, { to: "absent" }, at("08:12"));
  const missed = await getMissedLessons(school, { from: MONDAY, to: MONDAY });
  assert.ok(missed({ ...ref, subjectId, endTime: "10:00" }));
});

test("board and report", async () => {
  await run(at("08:15"));
  const board = await getBoard(people.censor, MONDAY, "fr", at("08:16"));
  assert.deepEqual(
    board.rows.map((r) => r.state),
    ["to_confirm", "next"]
  );
  assert.equal(board.rows[0].autoAt, at("08:25").toISOString());
  assert.equal(board.withoutTeacher, 1);
  await decide(people.censor, ref, { to: "absent" }, at("08:20"));
  await checkIn(people.teacher, scan("10:00"), at("10:00"));
  const report = await getReport(people.principal, "2027-01", "fr", at("18:00"));
  assert.equal(report.teachers.length, 1);
  assert.equal(report.teachers[0].planned, 2);
  assert.equal(report.teachers[0].present, 1);
  assert.equal(report.teachers[0].open, 1);
  assert.equal(report.teachers[0].missedMinutes, 120);
  assert.equal(report.teachers[0].rate, 0.5);
});

test("civilities are filled in where missing, in this school only", async () => {
  const other = await prisma.establishment.create({ data: { name: "Autre lycée" } });
  const add = async (establishmentId: string, civility: string | null = null) =>
    (
      await prisma.staff.create({
        data: { establishmentId, firstName: "A", lastName: "B", position: "x", civility },
      })
    ).id;
  const [man, woman, blank, known] = [
    await add(school),
    await add(school),
    await add(school),
    await add(school, "Mme"),
  ];
  const stranger = await add(other.id);
  const ids = [man, woman, blank, known, stranger];
  const filled = await fillCivilities(people.principal, [
    { id: man, civility: "M." },
    { id: woman, civility: "Mme" },
    { id: known, civility: "M." },
    { id: stranger, civility: "M." },
  ]);
  assert.equal(filled, 2);
  const now = await prisma.staff.findMany({ where: { id: { in: ids } } });
  assert.deepEqual(
    ids.map((id) => now.find((s) => s.id === id)!.civility),
    ["M.", "Mme", null, "Mme", null]
  );
  const log = await prisma.auditLog.findMany({ where: { entityId: { in: ids } } });
  assert.deepEqual(log.map((l) => l.entityId).sort(), [man, woman].sort());
  assert.ok(log.every((l) => l.actorUserId === people.principal.id));
  await prisma.staff.deleteMany({ where: { id: { in: ids } } });
  await prisma.establishment.delete({ where: { id: other.id } });
});
