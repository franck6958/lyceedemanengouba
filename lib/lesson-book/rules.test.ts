import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Actor,
  canAskCorrection,
  canComment,
  canDecideCorrection,
  canDelete,
  canExport,
  canRead,
  canReview,
  canWrite,
  computeRates,
  isLate,
  type NoteRef,
  occurrences,
  type RateNote,
  rate,
  type Slot,
  stateOf,
} from "./rules";

const actor = (role: Actor["role"], extra: Partial<Actor> = {}): Actor => ({
  id: "u",
  role,
  staffId: null,
  leads: [],
  ...extra,
});
const teacher = actor("enseignant", { staffId: "s1" });
const colleague = actor("enseignant", { staffId: "s2" });
const lead = actor("enseignant", { staffId: "s3", leads: ["maths"] });
const censor = actor("censeur", { staffId: "s4" });
const note = (status: NoteRef["status"], staffId = "s1"): NoteRef => ({
  staffId,
  subjectId: "maths",
  status,
});

test("only the author writes, and never once visaed", () => {
  assert.ok(canWrite(teacher, note("draft")));
  assert.ok(canWrite(teacher, note("signed")));
  assert.ok(!canWrite(teacher, note("visaed")));
  for (const other of [
    colleague,
    lead,
    censor,
    actor("direction"),
    actor("super_admin"),
    actor("inspecteur"),
    actor("parent"),
  ])
    assert.ok(!canWrite(other, note("draft")), other.role);
});

test("only a draft can be deleted", () => {
  assert.ok(canDelete(teacher, note("draft")));
  assert.ok(!canDelete(teacher, note("signed")));
  assert.ok(!canDelete(teacher, note("visaed")));
});

test("a draft is read by its author only", () => {
  assert.ok(canRead(teacher, note("draft")));
  for (const other of [lead, censor, actor("direction"), actor("inspecteur")])
    assert.ok(!canRead(other, note("draft")), other.role);
});

test("signed sessions: the school's staff, the lead in their subject", () => {
  for (const reader of [
    censor,
    lead,
    actor("direction"),
    actor("super_admin"),
    actor("inspecteur"),
  ])
    assert.ok(canRead(reader, note("signed")), reader.role);
  assert.ok(!canRead(colleague, note("signed")));
  assert.ok(!canRead(lead, { ...note("signed"), subjectId: "svt" }));
  for (const role of ["parent", "eleve", "secretariat"] as const)
    assert.ok(!canRead(actor(role), note("signed")), role);
});

test("the visa: the censeur, on signed sessions that are not theirs", () => {
  assert.ok(canReview(censor, note("signed")));
  assert.ok(!canReview(censor, note("draft")));
  assert.ok(!canReview(censor, note("visaed")));
  assert.ok(!canReview(censor, note("signed", "s4")));
  for (const other of [teacher, lead, actor("direction"), actor("super_admin")])
    assert.ok(!canReview(other, note("signed")), other.role);
});

test("comments, corrections and exports", () => {
  assert.ok(canComment(lead, note("signed")));
  assert.ok(!canComment(lead, note("signed", "s3")));
  assert.ok(!canComment(censor, note("signed")));
  assert.ok(canAskCorrection(teacher, note("visaed")));
  assert.ok(!canAskCorrection(teacher, note("signed")));
  assert.ok(canDecideCorrection(censor, note("visaed")));
  assert.ok(!canDecideCorrection(censor, note("visaed", "s4")));
  assert.ok(canExport(teacher, "s1"));
  assert.ok(!canExport(teacher, "s2"));
  assert.ok(canExport(actor("direction"), null));
  assert.ok(!canExport(actor("inspecteur"), null));
});

const slot = (
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  extra: Partial<Slot> = {}
): Slot => ({
  classId: "3A",
  subjectId: "maths",
  staffId: "s1",
  dayOfWeek,
  startTime,
  endTime,
  validFrom: null,
  validTo: null,
  ...extra,
});

test("periods that follow each other make one session", () => {
  // 7 December 2026 is a Monday.
  const found = occurrences(
    [
      slot(1, "08:25", "09:20"),
      slot(1, "07:30", "08:25"),
      slot(1, "10:30", "11:25"),
      slot(1, "09:20", "10:15", { subjectId: "svt" }),
    ],
    "2026-12-07",
    "2026-12-13",
    []
  );
  assert.deepEqual(
    found.map((o) => [o.subjectId, o.startTime, o.endTime]),
    [
      ["maths", "07:30", "09:20"],
      ["svt", "09:20", "10:15"],
      ["maths", "10:30", "11:25"],
    ]
  );
});

test("holidays and past timetables are respected", () => {
  const slots = [
    slot(1, "08:00", "09:00", { validTo: "2026-12-07" }),
    slot(1, "10:00", "12:00", { validFrom: "2026-12-08" }),
  ];
  const found = occurrences(slots, "2026-12-07", "2026-12-21", [
    { start: "2026-12-19", end: "2027-01-03" },
  ]);
  assert.deepEqual(
    found.map((o) => [o.date, o.startTime]),
    [
      ["2026-12-07", "08:00"],
      ["2026-12-14", "10:00"],
    ]
  );
});

test("late starts exactly after the delay, in school time", () => {
  const [o] = occurrences([slot(3, "08:00", "10:00")], "2026-12-09", "2026-12-09", []);
  // 10:00 in Cameroon is 09:00 UTC.
  assert.ok(!isLate(o, new Date("2026-12-10T09:00:00Z"), 24));
  assert.ok(isLate(o, new Date("2026-12-10T09:00:01Z"), 24));
  const now = new Date("2026-12-10T12:00:00Z");
  assert.equal(stateOf(o, null, now, 24), "late");
  assert.equal(stateOf(o, { status: "draft" }, now, 24), "late");
  assert.equal(stateOf(o, { status: "signed" }, now, 24), "signed");
  assert.equal(stateOf(o, null, new Date("2026-12-09T08:00:00Z"), 24), "todo");
  assert.equal(stateOf(o, null, new Date("2026-12-09T06:00:00Z"), 24), "next");
});

const done = (extra: Partial<RateNote>): RateNote => ({
  classId: "3A",
  subjectId: "maths",
  staffId: "s1",
  date: "2026-12-07",
  startTime: "08:00",
  endTime: "10:00",
  status: "signed",
  completed: false,
  syllabusLessonId: null,
  enrolledCount: null,
  absentCount: null,
  ...extra,
});

test("rates", () => {
  const rates = computeRates({
    occurrences: occurrences(
      [slot(1, "08:00", "10:00"), slot(3, "08:00", "10:00"), slot(5, "08:00", "10:00")],
      "2026-12-07",
      "2026-12-11",
      []
    ),
    notes: [
      done({ completed: true, syllabusLessonId: "l1", enrolledCount: 50, absentCount: 5 }),
      done({ date: "2026-12-09", startTime: "08:00", endTime: "09:00", enrolledCount: 50, absentCount: 0, status: "visaed" }),
      // Neither counts: a draft, and an old note without times.
      done({ date: "2026-12-09", status: "draft", completed: true, syllabusLessonId: "l2" }),
      done({ date: "2026-12-08", startTime: null, endTime: null }),
    ],
    lessons: [
      { id: "l1", isPractical: false, plannedOn: "2026-12-01" },
      { id: "l2", isPractical: false, plannedOn: "2026-12-08" },
      { id: "l3", isPractical: false, plannedOn: "2027-02-01" },
      { id: "l4", isPractical: false, plannedOn: null },
      { id: "t1", isPractical: true, plannedOn: "2026-12-02" },
      { id: "t2", isPractical: true, plannedOn: "2027-03-02" },
    ],
    now: new Date("2026-12-10T12:00:00Z"),
    today: "2026-12-10",
  });
  // Friday's lesson is still to come: 4 h due, 3 h done.
  assert.deepEqual(rates.hours, { done: 180, due: 240, rate: 0.75 });
  assert.deepEqual(rates.program, { done: 1, due: 4, rate: 0.25 });
  assert.deepEqual(rates.practicals, { done: 0, due: 1, rate: 0 });
  // (45 × 2 h + 50 × 1 h) / (50 × 3 h)
  assert.equal(rates.attendance.rate, 140 / 150);
  assert.equal(rates.behind, 2);
});

test("nothing due gives no rate, not zero", () => {
  assert.equal(rate(0, 0), null);
  const rates = computeRates({
    occurrences: [],
    notes: [],
    lessons: [],
    now: new Date(),
    today: "2026-12-10",
  });
  assert.equal(rates.hours.rate, null);
  assert.equal(rates.attendance.rate, null);
});

test("a lesson whose teacher was absent is neither to fill in nor late", () => {
  const o = {
    classId: "c",
    subjectId: "s",
    staffId: "t",
    date: "2026-12-07",
    startTime: "08:00",
    endTime: "10:00",
  };
  const later = new Date("2026-12-20T12:00:00Z");
  assert.equal(stateOf(o, null, later, 24), "late");
  assert.equal(stateOf(o, null, later, 24, true), "absent");
  assert.equal(stateOf(o, { status: "draft" }, later, 24, true), "draft");
  assert.equal(stateOf(o, { status: "signed" }, later, 24, true), "signed");
});
