import assert from "node:assert/strict";
import { test } from "node:test";
import { findStudent, parseDictation } from "./voice-grades";

const grades = (text: string, lang: "fr" | "en" = "fr") =>
  parseDictation(text, lang).map((d) =>
    d.type === "grade" ? [d.name, d.score] : d.type
  );

test("grades alone, as speech recognition writes them", () => {
  const cases: [string, number][] = [
    ["14", 14],
    ["14,5", 14.5],
    ["14.25", 14.25],
    ["14 sur 20", 14],
    ["14/20", 14],
    ["12,5/20", 12.5],
    ["quatorze", 14],
    ["dix-sept", 17],
    ["dix sept et demi", 17.5],
    ["14 et demi", 14.5],
    ["quatorze virgule vingt-cinq", 14.25],
    ["quatorze virgule soixante-quinze", 14.75],
    ["12 virgule 5", 12.5],
    ["huit virgule zéro cinq", 8.05],
    ["zéro", 0],
    ["vingt", 20],
    ["Vingt sur vingt.", 20],
  ];
  for (const [text, score] of cases) {
    assert.deepEqual(grades(text), [["", score]], text);
  }
  assert.deepEqual(grades("twelve and a half", "en"), [["", 12.5]]);
  assert.deepEqual(grades("seventeen point five out of twenty", "en"), [
    ["", 17.5],
  ]);
});

test("names, several grades and commands", () => {
  assert.deepEqual(grades("Abena Paul quatorze, Bella douze et demi"), [
    ["abena paul", 14],
    ["bella", 12.5],
  ]);
  assert.deepEqual(grades("14, 12, 9"), [["", 14], ["", 12], ["", 9]]);
  assert.deepEqual(grades("absent 12"), ["skip", ["", 12]]);
  assert.deepEqual(grades("retour"), ["back"]);
  assert.deepEqual(grades("Abena"), []);
});

test("what cannot be a grade is left out", () => {
  assert.deepEqual(grades("25"), []);
  assert.deepEqual(grades("141"), []);
  assert.deepEqual(grades("20,5"), []);
});

const CLASS = [
  "ABENA Paul", "ATANGANA Marie-Claire", "BELLA Awa", "DONGMO Éric",
  "FOTSO Junior", "KAMGA Luc", "KAMGA Lucie", "MBARGA Joseph",
  "NDONGO Christelle", "NGO MBOCK Désirée", "NGUEMA Alain", "NJOYA Ibrahim",
  "TCHOUAMENI Aurélien", "TCHAKOUNTE Rose",
];
const who = (spoken: string) => {
  const i = findStudent(spoken, CLASS);
  return i === null ? null : CLASS[i];
};

test("names written by ear", () => {
  const cases: [string, string][] = [
    ["abena", "ABENA Paul"],
    ["à Bena", "ABENA Paul"],
    ["atangana marie claire", "ATANGANA Marie-Claire"],
    ["dongmo", "DONGMO Éric"],
    ["dongo mo", "DONGMO Éric"],
    ["fotso", "FOTSO Junior"],
    ["photo so", "FOTSO Junior"],
    ["barga", "MBARGA Joseph"],
    ["ngo bock", "NGO MBOCK Désirée"],
    ["guéma", "NGUEMA Alain"],
    ["joya ibrahim", "NJOYA Ibrahim"],
    ["chouaméni", "TCHOUAMENI Aurélien"],
    ["chakounté rose", "TCHAKOUNTE Rose"],
    ["luc kamga", "KAMGA Luc"],
    ["kamga lucie", "KAMGA Lucie"],
  ];
  for (const [spoken, name] of cases) assert.equal(who(spoken), name, spoken);
});

test("never guesses", () => {
  // Two students have this last name.
  assert.equal(who("kamga"), null);
  // Too far from any name: the teacher is told rather than guessed for.
  assert.equal(who("chaque compte"), null);
  assert.equal(who("bonjour tout le monde"), null);
  assert.equal(who("zidane"), null);
});
