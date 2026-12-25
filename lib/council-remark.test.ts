import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COUNCIL_MESSAGES, REMARK_MAX_LENGTH } from "./council-messages";
import {
  contradictions,
  generateRemark,
  isGeneratedRemark,
  toRemarkResults,
  unusualPairs,
  type CouncilDecisions,
} from "./council-remark";
import { COUNCIL_FIELDS, type CouncilField } from "./report-card-fields";

const decide = (...fields: CouncilField[]) =>
  Object.fromEntries(
    COUNCIL_FIELDS.map((f) => [f, fields.includes(f)])
  ) as CouncilDecisions;
const all = Array.from({ length: 64 }, (_, set) =>
  decide(...COUNCIL_FIELDS.filter((_, bit) => set & (1 << bit)))
);
const results = { average: 9.2, strongest: "SVT", weakest: "Histoire" };
const END = "Point fort : SVT. À renforcer : Histoire.";
const fr = COUNCIL_MESSAGES.fr.decisions;
const remark = (...fields: CouncilField[]) =>
  generateRemark(results, decide(...fields), "fr");

describe("one decision", () => {
  const expected: Record<CouncilField, string> = {
    workBlame:
      "Le travail fourni est très insuffisant. Le conseil attend une reprise sérieuse et immédiate des efforts.",
    conductWarning:
      "Le comportement appelle une mise en garde. Une attitude plus respectueuse du règlement est attendue.",
    conductBlame:
      "Le comportement observé est inacceptable. Un changement d'attitude immédiat et durable est exigé.",
    honourRoll:
      "Résultats satisfaisants et travail sérieux, qui justifient l'inscription au tableau d'honneur. Poursuivez ainsi.",
    encouragements:
      "Des efforts réels et un engagement appréciable. Le conseil encourage à persévérer pour progresser davantage.",
    congratulations:
      "Excellents résultats et travail remarquable. Le conseil adresse ses félicitations et invite à maintenir ce niveau.",
  };
  for (const field of COUNCIL_FIELDS) {
    it(field, () => assert.equal(remark(field), `${expected[field]} ${END}`));
  }
});

describe("several decisions", () => {
  it("puts work before conduct", () => {
    assert.equal(
      remark("conductWarning", "workBlame"),
      `${fr.workBlame.text} ${fr.conductWarning.text} ${END}`
    );
    assert.equal(
      remark("conductBlame", "honourRoll"),
      `${fr.honourRoll.text} ${fr.conductBlame.text} ${END}`
    );
  });
  it("shortens the weaker decisions of the same kind", () => {
    assert.equal(
      remark("honourRoll", "encouragements", "congratulations"),
      `${fr.congratulations.text} ${fr.honourRoll.also} ${fr.encouragements.also} ${END}`
    );
    assert.equal(
      remark("conductWarning", "conductBlame"),
      `${fr.conductBlame.text} ${fr.conductWarning.also} ${END}`
    );
  });
  it("never repeats a sentence and always fits, in all 64 combinations", () => {
    for (const [lang, strongest, weakest] of [
      ["fr", "Éducation physique et sportive", "Éducation à la citoyenneté"],
      ["en", "Citizenship Education", "Literature in English"],
    ] as const) {
      for (const council of all) {
        const text = generateRemark({ average: 9, strongest, weakest }, council, lang);
        const sentences = text.split(/(?<=\.) /);
        assert.equal(new Set(sentences).size, sentences.length, text);
        if (contradictions(council).length === 0) {
          assert.ok(text.length <= REMARK_MAX_LENGTH, `${text.length}: ${text}`);
        }
      }
    }
  });
});

describe("no decision", () => {
  const auto = `Résultats insuffisants. Un travail plus régulier est nécessaire. ${END}`;
  it("falls back to the results", () => assert.equal(remark(), auto));
  it("ignores the decisions until the council has met", () =>
    assert.equal(generateRemark(results, null, "fr"), auto));
  it("follows the average", () => {
    const at = (average: number) =>
      generateRemark({ average, strongest: null, weakest: null }, null, "fr");
    assert.match(at(16), /^Excellent/);
    assert.match(at(15.99), /^Très bon/);
    assert.match(at(12), /^Bon/);
    assert.match(at(10), /^Trimestre satisfaisant/);
    assert.match(at(9.99), /^Résultats insuffisants/);
    assert.match(at(0), /^Résultats très faibles/);
  });
  it("says nothing without grades", () =>
    assert.equal(
      generateRemark({ average: null, strongest: null, weakest: null }, null, "fr"),
      ""
    ));
});

describe("strongest and weakest subjects", () => {
  const subject = (nameFr: string, average: number | null) => ({
    nameFr,
    nameEn: `${nameFr} (en)`,
    average,
  });
  it("come from the grades, in the language of the class", () => {
    const list = [subject("histoire", 6), subject("SVT", 15), subject("EPS", null)];
    assert.deepEqual(toRemarkResults(10, list, "fr"), {
      average: 10, strongest: "SVT", weakest: "Histoire",
    });
    assert.equal(toRemarkResults(10, list, "en").strongest, "SVT (en)");
  });
  it("are left out when they would be misleading", () =>
    assert.deepEqual(toRemarkResults(11, [subject("A", 11.9), subject("B", 10)], "fr"), {
      average: 11, strongest: null, weakest: null,
    }));
});

describe("combinations", () => {
  const rewards = ["honourRoll", "encouragements", "congratulations"] as const;
  for (const reward of rewards) {
    it(`${reward}: refused with a blame for work, unusual with a sanction`, () => {
      assert.deepEqual(contradictions(decide(reward, "workBlame")), [reward]);
      for (const sanction of ["conductWarning", "conductBlame"] as const) {
        assert.deepEqual(contradictions(decide(reward, sanction)), []);
        assert.deepEqual(unusualPairs(decide(reward, sanction)), {
          rewards: [reward], sanctions: [sanction],
        });
      }
    });
  }
  it("accepts rewards together, and a blame for work with a sanction", () => {
    for (const council of [decide(...rewards), decide("workBlame", "conductWarning", "conductBlame")]) {
      assert.deepEqual(contradictions(council), []);
      assert.equal(unusualPairs(council), null);
    }
  });
});

describe("text written by hand", () => {
  it("is told apart from every generated text", () => {
    for (const council of all) {
      const text = generateRemark(results, council, "fr");
      assert.ok(isGeneratedRemark(` ${text}\n`, results, "fr"));
      assert.ok(!isGeneratedRemark(`${text} Bravo.`, results, "fr"));
    }
    assert.ok(!isGeneratedRemark(remark().replace("SVT", "Dessin"), results, "fr"));
  });
  it("is not an empty field", () => assert.ok(isGeneratedRemark(" ", results, "fr")));
});
