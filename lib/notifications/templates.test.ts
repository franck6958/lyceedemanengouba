import assert from "node:assert/strict";
import { test } from "node:test";
import { routing } from "../../i18n/routing";
import { periodName } from "../names";
import { absenceTemplate, examTemplate, honourTemplate, resultsTemplate } from "./templates";

for (const locale of routing.locales) {
  test(`messages to families in ${locale}`, () => {
    const results = resultsTemplate(locale, {
      studentName: "Tchoumi Prisca",
      termName: "Trimestre 1",
      average: 12.5,
      rank: 3,
      classSize: 40,
    });
    // Read back by the notifications page and by getPublishedTerms.
    const term = periodName("Trimestre 1", locale);
    assert.ok(results.subject.endsWith(` — Tchoumi Prisca (${term})`));
    assert.match(results.body, /: 12\.50\/20 — \S+ ?: 3\/40/);

    const honour = honourTemplate(locale, "issued", {
      studentName: "Tchoumi Prisca",
      termName: "Trimestre 1",
      average: 15,
    });
    assert.ok(honour.subject.endsWith(`(${term})`));

    // The notifications page reads the child and the exam in the subject.
    const exam = examTemplate(locale, {
      studentName: "Tchoumi Prisca",
      title: "Évaluation 3",
      subject: "Maths",
    });
    assert.ok(exam.subject.endsWith(" — Tchoumi Prisca (Évaluation 3)"));
    assert.ok(exam.body.includes("Maths") && exam.body.includes("Évaluation 3"));

    const { body } = absenceTemplate(locale, {
      studentName: "Tchoumi Prisca",
      className: "3ème",
      date: "2026-12-24",
      takenBy: { name: "Moukoko", role: "enseignant", position: null, subject: null },
      takenOn: "2026-12-24",
      takenAt: "08:15",
      lesson: {
        startTime: "07:30",
        endTime: "08:25",
        subject: { nameFr: "Mathématiques", nameEn: "Mathematics" },
      },
      justified: false,
    });
    assert.ok(body.includes("08:15") && body.includes("Moukoko"));
    assert.ok(!/undefined|\[object/.test(body + results.body + honour.body + exam.body));
  });
}
