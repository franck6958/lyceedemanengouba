import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contentChanges,
  hasStarted,
  matchingLesson,
  sessionIssue,
  sessionState,
  type SessionContent,
} from "./lesson-session";

const base = {
  date: "2027-01-12",
  startTime: "10:15",
  endTime: "12:15",
  since: "2026-12-26",
};
const state = (
  status: "draft" | "signed" | "visaed" | null,
  now: string,
  extra = {},
) => sessionState({ ...base, status, now: new Date(now), ...extra });

test("late a day after the lesson, at the school's time", () => {
  assert.equal(state(null, "2027-01-12T09:14:00Z"), "upcoming");
  assert.equal(state(null, "2027-01-12T09:15:00Z"), "toFill");
  assert.equal(state(null, "2027-01-13T11:15:00Z"), "toFill");
  assert.equal(state(null, "2027-01-13T11:16:00Z"), "late");
  assert.equal(state("draft", "2027-01-13T11:16:00Z"), "late");
  assert.equal(state("draft", "2027-01-12T12:00:00Z"), "draft");
  assert.equal(state("signed", "2027-02-01T12:00:00Z"), "signed");
  assert.equal(
    state(null, "2027-01-13T11:16:00Z", { since: "2027-01-13" }),
    "toFill",
  );
});

test("nothing is signed ahead", () => {
  assert.equal(
    hasStarted("2027-01-12", "10:15", new Date("2027-01-12T09:14:00Z")),
    false,
  );
  assert.equal(
    hasStarted("2027-01-12", "10:15", new Date("2027-01-12T09:15:00Z")),
    true,
  );
});

test("what the discipline office should look at", () => {
  const planned = [
    { startTime: "08:00", endTime: "10:00" },
    { startTime: "13:00", endTime: "15:00" },
  ];
  const issue = (startTime: string | null, endTime: string | null) =>
    sessionIssue({ startTime, endTime }, planned);
  assert.equal(issue("08:00", "10:00"), null);
  assert.deepEqual(issue("13:00", "14:00"), {
    kind: "duration",
    declared: 60,
    planned: 120,
  });
  assert.deepEqual(issue("10:00", "11:00"), { kind: "offTimetable" });
  assert.deepEqual(issue(null, null), { kind: "noHours" });
  assert.equal(
    matchingLesson({ startTime: "08:30", endTime: "10:00" }, planned),
    planned[0],
  );
});

test("a correction keeps only what changes", () => {
  const content: SessionContent = {
    kind: "lesson",
    title: "Thalès",
    lesson: "Énoncé",
    steps: { rule: "a/b" },
    context: null,
    expectedAction: null,
    resources: null,
    materials: null,
    homework: null,
    dueDate: null,
    observations: null,
    remediation: null,
  };
  assert.equal(
    contentChanges(content, {
      ...content,
      title: "Thalès",
      steps: { rule: "a/b", discovery: "" },
    }),
    null,
  );
  assert.deepEqual(
    contentChanges(content, {
      ...content,
      lesson: "Énoncé et preuve",
      steps: {},
    }),
    {
      before: { lesson: "Énoncé", steps: { rule: "a/b" } },
      after: { lesson: "Énoncé et preuve", steps: {} },
    },
  );
});
