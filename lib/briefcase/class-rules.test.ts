import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionValues } from "@/lib/validation/lesson-book";
import {
  chooseLesson,
  countRoll,
  fillSession,
  lessonAt,
  nextTime,
  type RollEntry,
  timeLeft,
} from "./class-rules";

const day = { date: "2027-01-07" };
const first = { ...day, startTime: "09:20", endTime: "10:15" };
const second = { ...day, startTime: "10:15", endTime: "11:10" };
const at = (time: string) => new Date(`2027-01-07T${time}:00+01:00`);

test("the lesson under way is found, a little before its start too", () => {
  const find = (time: string) => lessonAt([second, first], at(time), 15);
  assert.equal(find("09:00"), null);
  assert.equal(find("09:06"), first);
  assert.equal(find("09:59"), first);
  // Between two lessons, the teacher is at the door of the next one.
  assert.equal(find("10:05"), second);
  assert.equal(find("11:10"), null);
});

test("the time left is counted in school time", () => {
  assert.deepEqual(timeLeft(first, at("09:15")), { until: "start", minutes: 5 });
  assert.deepEqual(timeLeft(first, at("09:37")), { until: "end", minutes: 38 });
  assert.equal(timeLeft(first, at("10:15")), null);
});

test("next time starts on the page after, until the course is finished", () => {
  assert.deepEqual(nextTime(6, 12), { page: 7, finished: false });
  // The last page is still to be read.
  assert.deepEqual(nextTime(11, 12), { page: 12, finished: false });
  assert.deepEqual(nextTime(12, 12), { page: 12, finished: true });
});

const pupil = (absent: boolean, late = false) =>
  ({ absent, late }) as RollEntry;
test("the roll call is counted once per pupil", () => {
  assert.deepEqual(
    countRoll([pupil(false), pupil(true), pupil(false, true), pupil(true, true)]),
    { enrolled: 4, absent: 2, late: 1 }
  );
});

const option = (id: string, isPractical = false) => ({
  id,
  number: 1,
  title: id,
  isPractical,
  module: "1",
  situationFamily: null,
  context: `context of ${id}`,
  expectedAction: "",
  resources: "",
});
const empty = {
  lesson: "",
  enrolledCount: 60,
  absentCount: null,
  syllabusLessonId: null,
  completed: false,
  kind: "course",
  context: "",
  expectedAction: "",
  resources: "",
} as unknown as SessionValues;

test("the lesson book is filled in without touching what the teacher wrote", () => {
  const roll = { enrolled: 60, absent: 3 };
  const filled = fillSession(empty, {
    done: "Pages 4 à 5",
    before: undefined,
    roll,
    lesson: option("equations"),
  });
  assert.equal(filled.lesson, "Pages 4 à 5");
  assert.equal(filled.absentCount, 3);
  assert.equal(filled.syllabusLessonId, "equations");
  assert.equal(filled.context, "context of equations");

  // One page more was read since: the app's own words follow.
  const again = { done: "Pages 4 à 6", before: "Pages 4 à 5", roll: null, lesson: null };
  assert.equal(fillSession(filled, again).lesson, "Pages 4 à 6");
  // The teacher's own stay, and unknown absences stay unknown.
  const own = fillSession({ ...empty, lesson: "Exercices" }, again);
  assert.equal(own.lesson, "Exercices");
  assert.equal(own.absentCount, null);
});

test("another lesson of the programme brings its own texts", () => {
  const [a, b] = [option("a"), option("b", true)];
  const values = { ...chooseLesson(empty, null, a), completed: true };
  const moved = chooseLesson(values, a, b);
  assert.equal(moved.context, "context of b");
  assert.equal(moved.kind, "practical");
  assert.equal(moved.completed, false);
  assert.equal(chooseLesson({ ...values, context: "mine" }, a, b).context, "mine");
  assert.equal(chooseLesson(values, a, a), values);
});
