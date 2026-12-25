import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeLessons, pickLesson, shouldTellParents, summarizeDay } from "./day-attendance";

const lesson = (startTime: string, endTime: string, subjectId = "ma", staffId = "t1") => ({
  startTime, endTime, subjectId, staffId,
});
const at = (startTime: string, present: boolean, extra = {}) => ({
  startTime, present, late: false, justified: false, justification: null, ...extra,
});

test("a double period is one lesson", () => {
  assert.deepEqual(
    mergeLessons([lesson("08:25", "09:20"), lesson("07:30", "08:25"), lesson("09:20", "10:15", "fr")]),
    [lesson("07:30", "09:20"), lesson("09:20", "10:15", "fr")]
  );
  assert.equal(mergeLessons([lesson("07:30", "08:25"), lesson("10:30", "11:25")]).length, 2);
  assert.equal(mergeLessons([lesson("07:30", "08:25"), lesson("08:25", "09:20", "ma", "t2")]).length, 2);
});

test("absent for the day only when missing from every lesson", () => {
  assert.equal(summarizeDay([at("07:30", false), at("09:20", false)]).present, false);
  assert.equal(summarizeDay([at("07:30", true), at("09:20", false)]).present, true);
});

test("missing the first lesson is a lateness, leaving early is not", () => {
  assert.equal(summarizeDay([at("09:20", true), at("07:30", false)]).late, true);
  assert.equal(summarizeDay([at("07:30", true), at("09:20", false)]).late, false);
  assert.equal(summarizeDay([at("07:30", true), at("09:20", true, { late: true })]).late, true);
});

test("a day is justified when every missed lesson is", () => {
  const j = { justified: true, justification: "Malade" };
  assert.deepEqual(summarizeDay([at("07:30", false, j), at("09:20", false, j)]), {
    present: false, late: false, ...j,
  });
  assert.equal(summarizeDay([at("07:30", false, j), at("09:20", false)]).justified, false);
});

test("parents are told of changes, not of every lesson", () => {
  const yes = at("", true), no = at("", false), late = at("", true, { late: true });
  const say = (now: typeof yes, saved: typeof yes | null, before: typeof yes | null, isToday = true) =>
    shouldTellParents(now, { saved, before, isToday });
  assert.equal(say(yes, null, null), true);
  assert.equal(say(yes, null, null, false), false);
  assert.equal(say(yes, null, yes), false);
  assert.equal(say(no, null, yes), true);
  assert.equal(say(no, null, no), false);
  assert.equal(say(yes, null, no), true);
  assert.equal(say(late, null, yes), true);
  assert.equal(say(no, no, null), false);
  assert.equal(say(yes, no, null, false), true);
  assert.equal(say(at("", false, { justified: true }), no, null), true);
});

test("opens the lesson going on, a teacher's own first", () => {
  const l = (startTime: string, endTime: string, id: string, call: object | null = null) => ({
    startTime, endTime, teacher: { id }, call,
  });
  const day = [l("07:30", "09:20", "a", {}), l("09:20", "10:15", "b"), l("10:30", "12:20", "a")];
  const open = (now: string | null, staffId: string | null, at?: string) =>
    pickLesson(day, { now, staffId, at })?.startTime;
  assert.equal(open("09:30", null), "09:20");
  assert.equal(open("09:30", "a"), "07:30");
  assert.equal(open("10:25", "a"), "10:30");
  assert.equal(open("06:00", null), "07:30");
  assert.equal(open("13:00", null), "09:20");
  assert.equal(open(null, null), "09:20");
  assert.equal(open("09:30", null, "07:30"), "07:30");
  assert.equal(open("09:30", null, "08:25"), "07:30");
  assert.equal(open("08:00", null, "99:99"), "07:30");
});
