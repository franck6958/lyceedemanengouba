import assert from "node:assert/strict";
import { test } from "node:test";
import { explainReport, type TermSummary, trendOf } from "./report-speech";

const summary: TermSummary = {
  firstName: "Awa",
  className: "6ème A",
  termName: "Trimestre 2",
  average: 13.5,
  rank: 1,
  classSize: 42,
  classAverage: 11.256,
  progress: { since: "term", from: 12, to: 13.5 },
  subjects: [
    { nameFr: "Mathématiques", nameEn: "Mathematics", average: 16 },
    { nameFr: "Français", nameEn: "French", average: 12.25 },
    { nameFr: "Histoire", nameEn: "History", average: 8 },
  ],
  absences: { unit: "days", count: 2, unjustified: 1, inTerm: true },
  lates: { count: 1, inTerm: true },
  council: ["honourRoll"],
  remark: "Bon trimestre.",
  remarkLang: "fr",
  decision: null,
};
const text = (s: TermSummary, lang: "fr" | "en") =>
  explainReport(s, lang)
    .map((x) => x.text)
    .join("\n");

test("in French", () => {
  assert.equal(
    text(summary, "fr"),
    `Voici le bulletin d'Awa, classe de 6ème A, Trimestre 2.
La moyenne générale est de 13,5 sur 20, avec la mention assez bien.
Awa occupe la 1re place sur 42 élèves.
La moyenne de la classe est de 11,26 : Awa est au-dessus.
Il y a du progrès : la moyenne passe de 12 à 13,5 depuis le trimestre d'avant.
Les points forts sont : Mathématiques, 16 sur 20 et Français, 12,25 sur 20.
Il faut travailler davantage : Histoire, 8 sur 20.
Il y a 2 jours d'absence ce trimestre, dont 1 sans justification.
Il y a aussi 1 retard ce trimestre.
Le conseil accorde le tableau d'honneur.
Voici le mot du conseil de classe.
Bon trimestre.
Pour toute question, écrivez au lycée depuis la messagerie.`
  );
});

test("in English, the remark keeps the language it was written in", () => {
  const sentences = explainReport(summary, "en");
  assert.equal(
    sentences[1].text,
    "The overall average is 13.5 out of 20, which is graded fairly good."
  );
  assert.equal(sentences[2].text, "Awa is 1st out of 42 students.");
  assert.deepEqual(
    sentences.find((s) => s.text === "Bon trimestre."),
    { text: "Bon trimestre.", lang: "fr" }
  );
  assert.ok(sentences.every((s) => s.lang === "en" || s.text === "Bon trimestre."));
});

test("a weak term is told plainly, without what is not known", () => {
  const weak: TermSummary = {
    ...summary,
    average: 8.75,
    rank: null,
    classAverage: null,
    progress: { since: "sequence", from: 10, to: 8.75 },
    subjects: [{ nameFr: "Français", nameEn: "French", average: 8.75 }],
    absences: { unit: "hours", count: 1, unjustified: 0, inTerm: true },
    lates: { count: 0, inTerm: false },
    council: [],
    remark: null,
    decision: { fr: "Redouble", en: "To repeat the class" },
  };
  assert.equal(
    text(weak, "fr"),
    `Voici le bulletin d'Awa, classe de 6ème A, Trimestre 2.
La moyenne générale est de 8,75 sur 20, avec la mention insuffisant.
Il faut au moins 10 sur 20 : il manque 1,25 point.
Les résultats ont baissé : la moyenne passe de 10 à 8,75 depuis la séquence d'avant.
Il faut travailler davantage : Français, 8,75 sur 20.
Il y a 1 heure d'absence ce trimestre, avec justification.
Décision de fin d'année : Redouble.
Pour toute question, écrivez au lycée depuis la messagerie.`
  );
});

test("small moves are steady", () => {
  assert.equal(trendOf({ from: 12, to: 12.2 }), "steady");
  assert.equal(trendOf({ from: 12, to: 11.7 }), "down");
});
