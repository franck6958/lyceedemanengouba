import assert from "node:assert/strict";
import { test } from "node:test";
import {
  absenceStatus,
  addOpenHours,
  announcedFor,
  applyChanges,
  arrival,
  closedDays,
  distanceBetween,
  duringExam,
  lessonToCheckIn,
  placeOf,
  scanTime,
  totalsOf,
  type PlannedLesson,
} from "./rules";
import { gsmText } from "./messages";

const lesson = (over: Partial<PlannedLesson> = {}): PlannedLesson => ({
  classId: "3A",
  subjectId: "maths",
  staffId: "x",
  room: "Salle 12",
  date: "2027-01-04",
  startTime: "08:00",
  endTime: "10:00",
  ...over,
});
/** Monday 4 January 2027, school time. */
const at = (time: string, date = "2027-01-04") => new Date(`${date}T${time}:00+01:00`);

test("a cancelled lesson goes, a moved one comes elsewhere", () => {
  const change = {
    classId: "3A",
    subjectId: "maths",
    staffId: "x",
    date: "2027-01-04",
    startTime: "08:00",
    newDate: null,
    newStartTime: null,
    newEndTime: null,
    newRoom: null,
  };
  assert.deepEqual(applyChanges([lesson()], [change], "2027-01-04", "2027-01-04"), []);
  const moved = {
    ...change,
    newDate: "2027-01-06",
    newStartTime: "14:00",
    newEndTime: "16:00",
    newRoom: "Labo",
  };
  assert.deepEqual(applyChanges([lesson()], [moved], "2027-01-04", "2027-01-04"), []);
  assert.deepEqual(applyChanges([], [moved], "2027-01-06", "2027-01-06"), [
    lesson({ date: "2027-01-06", startTime: "14:00", endTime: "16:00", room: "Labo" }),
  ]);
  // Another teacher's lesson at the same time stays.
  assert.equal(
    applyChanges([lesson({ staffId: "y" })], [change], "2027-01-04", "2027-01-04").length,
    1
  );
});

test("exams replace the lessons of the classes that sit them", () => {
  const exam = {
    startDate: "2027-01-04",
    endDate: "2027-01-05",
    startTime: null,
    endTime: null,
    classId: null,
    sectionId: null,
  };
  assert.ok(duringExam(lesson(), "FR", [exam]));
  assert.ok(!duringExam(lesson({ date: "2027-01-06" }), "FR", [exam]));
  assert.ok(!duringExam(lesson(), "FR", [{ ...exam, sectionId: "EN" }]));
  assert.ok(!duringExam(lesson(), "FR", [{ ...exam, classId: "3B" }]));
  assert.ok(!duringExam(lesson(), "FR", [{ ...exam, startTime: "10:00", endTime: "12:00" }]));
});

test("which lesson a scan is for", () => {
  const second = lesson({ classId: "4B", startTime: "10:00", endTime: "12:00", room: "Salle 3" });
  const find = (time: string, room: string | null, done: string[] = []) =>
    lessonToCheckIn([lesson(), second], {
      at: at(time),
      earlyMinutes: 10,
      room,
      isDone: (l) => done.includes(l.classId),
    });
  assert.equal(find("07:49", null), null);
  assert.equal(find("07:50", null)?.lesson.classId, "3A");
  assert.equal(find("09:49", null)?.lesson.classId, "3A");
  // Between the two: the next one, unless the room says otherwise.
  assert.equal(find("09:55", null)?.lesson.classId, "4B");
  assert.equal(find("09:55", "salle  12 ")?.lesson.classId, "3A");
  assert.deepEqual(find("08:30", null, ["3A"])?.done, true);
  assert.equal(find("12:00", null), null);
});

test("late only beyond the margin", () => {
  assert.equal(arrival(lesson(), at("07:55"), 5).status, "present");
  assert.equal(arrival(lesson(), at("08:05"), 5).status, "present");
  assert.deepEqual(arrival(lesson(), at("08:06"), 5), { status: "late", lateMinutes: 6 });
});

test("the place: refused only when it is certain", () => {
  const school = { latitude: 4.95, longitude: 9.93, radius: 200 };
  const near = { latitude: 4.951, longitude: 9.93, accuracy: 20 };
  const town = { latitude: 4.97, longitude: 9.93, accuracy: 20 };
  assert.ok(Math.abs(distanceBetween(school, near) - 111) < 2);
  assert.equal(placeOf(school, near).verdict, "here");
  assert.equal(placeOf(school, town).verdict, "far");
  // The device is not sure itself.
  assert.equal(placeOf(school, { ...town, accuracy: 3000 }).verdict, "imprecise");
  assert.equal(placeOf(school, null).verdict, "no_position");
  assert.equal(placeOf(null, town).verdict, "unknown");
});

test("a scan kept offline has its real time, even with a wrong clock", () => {
  const now = at("09:30");
  // The device is an hour ahead: scanned at its 09:00, sent at its 10:30.
  const scan = scanTime(at("09:00"), at("10:30"), now);
  assert.equal(scan.at.getTime(), at("08:00").getTime());
  assert.ok(scan.offline && scan.wrongClock && !scan.tooOld);
  const online = scanTime(at("09:30"), at("09:30"), now);
  assert.ok(!online.offline && !online.wrongClock);
});

test("deadlines skip weekends and holidays", () => {
  const closed = closedDays([{ start: "2027-01-12", end: "2027-01-12" }]);
  const iso = (d: Date) => d.toISOString();
  // Monday to Wednesday.
  assert.equal(iso(addOpenHours(at("08:25"), 48, closed)), iso(at("08:25", "2027-01-06")));
  // Friday to Tuesday, but Tuesday 12 is a holiday: Wednesday.
  assert.equal(
    iso(addOpenHours(at("08:25", "2027-01-08"), 48, closed)),
    iso(at("08:25", "2027-01-13"))
  );
  // On a Saturday, the count starts on Monday morning.
  assert.equal(
    iso(addOpenHours(at("10:00", "2027-01-16"), 24, closed)),
    iso(at("00:00", "2027-01-19"))
  );
});

test("announced absences", () => {
  const e = { startsAt: at("08:00"), endsAt: at("10:00") };
  assert.ok(announcedFor(e, lesson()));
  assert.ok(!announcedFor(e, lesson({ startTime: "10:00" })));
  assert.ok(!announcedFor({ startsAt: null, endsAt: null }, lesson()));
  assert.equal(absenceStatus({ status: "accepted" }), "justified");
  assert.equal(absenceStatus({ status: "pending" }), "under_review");
  assert.equal(absenceStatus({ status: "refused" }), "awaiting");
  assert.equal(absenceStatus(null), "awaiting");
});

test("totals of a report", () => {
  const session = (date: string, status: Parameters<typeof totalsOf>[1][0]["status"], lateMinutes: number | null = null) => ({
    ...lesson({ date }),
    status,
    lateMinutes,
  });
  const planned = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"].map(
    (date) => lesson({ date })
  );
  const totals = totalsOf(
    planned,
    [
      session("2027-01-04", "present"),
      session("2027-01-05", "late", 12),
      session("2027-01-06", "unjustified"),
      session("2027-01-08", "cancelled"),
    ],
    at("18:00", "2027-01-08")
  );
  assert.deepEqual(totals, {
    planned: 4,
    present: 1,
    late: 1,
    lateMinutes: 12,
    justified: 0,
    unjustified: 1,
    open: 0,
    missedMinutes: 120,
    unknown: 1,
    rate: 2 / 3,
  });
  assert.equal(totalsOf([], [], at("18:00")).rate, null);
});

test("an SMS only has characters that cost one", () => {
  assert.equal(gsmText("Reçu — l’élève « été » à Noël"), "Recu - l'élève \"été\" à Noel");
});
