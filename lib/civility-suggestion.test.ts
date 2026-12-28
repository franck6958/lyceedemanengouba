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
    "Dieudonné": "M.",
    "Dieudonnée": "Mme",
  };
  for (const [name, expected] of Object.entries(cases))
    assert.equal(suggestCivility(name), expected, name);
});

test("no proposal when unknown or given to both", () => {
  for (const name of ["Dominique", "Claude", "Divine", "Prudence", "Xyz", "", " - "])
    assert.equal(suggestCivility(name), null, name);
});

test("a name is in one list only", () => {
  const all = Object.values(NAME_LISTS).flatMap((list) => [...list]);
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((name) => /^[a-z]+$/.test(name)));
});
