import assert from "node:assert/strict";
import { test } from "node:test";
import { courseForSlot, pageWithin } from "./rules";

const slot = { classId: "3e", subjectId: "maths", date: "2027-01-07", startTime: "09:20" };
const read = (pages: number, lastPage: number) => () => ({ pages, lastPage });

test("the course chosen for a lesson comes first", () => {
  const picks = [
    { ...slot, date: "2027-01-05", courseId: "before" },
    { ...slot, courseId: "chosen" },
  ];
  assert.equal(courseForSlot(slot, picks, read(12, 12)), "chosen");
});

test("a course under way goes on at the next lesson of the class", () => {
  const picks = [
    { ...slot, date: "2027-01-04", courseId: "older" },
    { ...slot, date: "2027-01-05", courseId: "before" },
    { ...slot, date: "2027-01-07", startTime: "10:30", courseId: "after" },
    { ...slot, date: "2027-01-06", classId: "1A", courseId: "other class" },
  ];
  assert.equal(courseForSlot(slot, picks, read(12, 4)), "before");
  // Read to the end: the teacher chooses the next one.
  assert.equal(courseForSlot(slot, picks, read(12, 12)), null);
  // Deleted since.
  assert.equal(courseForSlot(slot, picks, () => null), null);
  assert.equal(courseForSlot(slot, [], read(12, 4)), null);
});

test("a page number always exists", () => {
  assert.equal(pageWithin(4, 12), 4);
  assert.equal(pageWithin(40, 12), 12);
  assert.equal(pageWithin(0, 12), 1);
  assert.equal(pageWithin(NaN, 12), 1);
  assert.equal(pageWithin(3, 0), 1);
});

test("a course chosen for either period of a double lesson counts", () => {
  const double = { ...slot, endTime: "11:10" };
  const second = [{ ...slot, startTime: "10:15", courseId: "second" }];
  assert.equal(courseForSlot(double, second, read(12, 1)), "second");
  assert.equal(courseForSlot(slot, second, read(12, 1)), null);
});

test("what the teacher said at the end of the lesson beats the page reached", () => {
  const picks = [{ ...slot, date: "2027-01-05", courseId: "before" }];
  const said = (finished: boolean) => () => ({ pages: 12, lastPage: 12, finished });
  // Eleven pages read: the twelfth is still to come.
  assert.equal(courseForSlot(slot, picks, said(false)), "before");
  assert.equal(courseForSlot(slot, picks, said(true)), null);
});
