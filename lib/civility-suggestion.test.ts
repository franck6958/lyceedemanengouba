import assert from "node:assert/strict";
import { test } from "node:test";
import { NAME_LISTS, suggestCivility } from "./civility-suggestion";

test("the first known name decides, whatever the accents and capitals", () => {
  const cases = {
    "Jean-Marie": "M.",
    "MARIE CLAUDE": "Mme",
    Irène: "Mme",
    irene: "Mme",
    "René": "M.",
    "Renée": "Mme",
    "Ngono Hortense": "Mme",
    Kingsley: "M.",
    Aboubakar: "M.",
    "Aïssatou": "Mme",
    Hadidja: "Mme",
    Princewill: "M.",
    Loveline: "Mme",
    Maryvonne: "Mme",
    Gratien: "M.",
    "Dieudonné": "M.",
    "Dieudonnée": "Mme",
  };
  for (const [name, expected] of Object.entries(cases))
    assert.deepEqual(suggestCivility(name), { civility: expected, sure: true }, name);
});

test("given to both: the more common one, marked as unsure", () => {
  const cases = {
    Yannick: "M.",
    Dominique: "M.",
    Blessing: "Mme",
    Kennedy: "M.",
    "Claude Bernard": "M.",
    "Dominique Hortense": "Mme",
  };
  for (const [name, expected] of Object.entries(cases))
    assert.deepEqual(suggestCivility(name), { civility: expected, sure: false }, name);
});

test("no proposal when unknown", () => {
  for (const name of ["Xyz", "", " - "]) assert.equal(suggestCivility(name), null, name);
});

test("a name is in one list only", () => {
  const all = Object.values(NAME_LISTS).flatMap((list) => [...list]);
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((name) => /^[a-z]+$/.test(name)));
});
