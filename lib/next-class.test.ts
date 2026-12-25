import assert from "node:assert/strict";
import { test } from "node:test";
import { isLastLevel, nextClass, sameClass } from "./next-class";

const make = (names: string[]) =>
  names.map((name) => {
    const level =
      name.match(/^(Form \d|Lower Sixth|Upper Sixth|\S+)/)?.[0] ?? name;
    return { id: name, name, level };
  });
const FR = make([
  "6ème", "5ème", "4ème", "3ème", "2nde A", "2nde C",
  "1ère A", "1ère C", "1ère D", "Tle A", "Tle C", "Tle D",
]);
const EN = make([
  "Form 1", "Form 2", "Form 3", "Form 4", "Form 5",
  "Lower Sixth Arts", "Lower Sixth Science",
  "Upper Sixth Arts", "Upper Sixth Science",
]);
const next = (name: string, all = [...FR, ...EN]) =>
  nextClass(all.find((c) => c.name === name)!, all);

test("one class above", () => {
  assert.equal(next("6ème"), "5ème");
  assert.equal(next("4ème"), "3ème");
  assert.equal(next("Form 4"), "Form 5");
});

test("the stream is followed", () => {
  assert.equal(next("2nde C"), "1ère C");
  assert.equal(next("1ère D"), "Tle D");
  assert.equal(next("Lower Sixth Science"), "Upper Sixth Science");
  assert.equal(next("6ème 2", make(["6ème 1", "6ème 2", "5ème 1", "5ème 2"])), "5ème 2");
});

test("several classes possible: people choose", () => {
  assert.equal(next("3ème"), null);
  assert.equal(next("Form 5"), null);
});

test("the last year leads nowhere", () => {
  for (const name of ["Tle C", "Upper Sixth Arts"]) {
    assert.equal(next(name), null);
    assert.ok(isLastLevel([...FR, ...EN].find((c) => c.name === name)!));
  }
  assert.equal(isLastLevel(FR[0]), false);
});

test("repeating keeps the class", () => {
  assert.equal(sameClass(FR[5], FR), "2nde C");
  assert.equal(sameClass({ id: "x", name: "6ème M1", level: "6ème" }, FR), "6ème");
  assert.equal(sameClass({ id: "x", name: "2nde Z", level: "2nde" }, FR), null);
});
