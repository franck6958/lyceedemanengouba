import {
  COUNCIL_MESSAGES,
  STRONG_FROM,
  WEAK_BELOW,
  type RemarkLang,
} from "@/lib/council-messages";
import { COUNCIL_FIELDS, type CouncilField } from "@/lib/report-card-fields";

export type CouncilDecisions = Record<CouncilField, boolean>;

/** What a term's grades say, ready to be put into words. */
export type RemarkResults = {
  average: number | null;
  strongest: string | null;
  weakest: string | null;
};

/** Work first, then conduct; in each kind the strongest decision opens. */
const WORK_ORDER = [
  "congratulations",
  "honourRoll",
  "encouragements",
  "workBlame",
] as const satisfies readonly CouncilField[];
const CONDUCT_ORDER = [
  "conductBlame",
  "conductWarning",
] as const satisfies readonly CouncilField[];

const REWARDS: readonly CouncilField[] = [
  "congratulations",
  "honourRoll",
  "encouragements",
];
const CONDUCT_SANCTIONS: readonly CouncilField[] = CONDUCT_ORDER;

export function toRemarkResults(
  average: number | null,
  subjects: { nameFr: string; nameEn: string; average: number | null }[],
  lang: RemarkLang
): RemarkResults {
  const graded = subjects
    .flatMap(({ nameFr, nameEn, average: value }) =>
      value === null ? [] : [{ name: lang === "en" ? nameEn : nameFr, value }]
    )
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, lang));
  const best = graded.at(0);
  const last = graded.at(-1);
  const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
  return {
    average,
    strongest: best && best.value >= STRONG_FROM ? capital(best.name) : null,
    weakest: last && last.value < WEAK_BELOW ? capital(last.name) : null,
  };
}

/** Rewards and a blame for work contradict each other: they can't be combined. */
export function contradictions(council: CouncilDecisions): CouncilField[] {
  return council.workBlame ? REWARDS.filter((field) => council[field]) : [];
}

/** Rewards given together with a conduct sanction: possible, but unusual. */
export function unusualPairs(
  council: CouncilDecisions
): { rewards: CouncilField[]; sanctions: CouncilField[] } | null {
  const rewards = REWARDS.filter((field) => council[field]);
  const sanctions = CONDUCT_SANCTIONS.filter((field) => council[field]);
  return rewards.length > 0 && sanctions.length > 0
    ? { rewards, sanctions }
    : null;
}

/**
 * The remark for these decisions, or the one based on the results when there is
 * none. `council` is null as long as the council has not met. Empty when there
 * is nothing to say: no decision and no grades.
 */
export function generateRemark(
  results: RemarkResults,
  council: CouncilDecisions | null,
  lang: RemarkLang
): string {
  const messages = COUNCIL_MESSAGES[lang];
  const sentences = [WORK_ORDER, CONDUCT_ORDER].flatMap((order) =>
    order
      .filter((field) => council?.[field])
      .map((field, i) => {
        const { text, also } = messages.decisions[field];
        return i > 0 && also ? also : text;
      })
  );
  const { average, strongest, weakest } = results;
  if (sentences.length === 0 && average !== null) {
    const band = messages.results.find(([from]) => average >= from);
    if (band) sentences.push(band[1]);
  }
  if (strongest) sentences.push(messages.strong(strongest));
  if (weakest) sentences.push(messages.weak(weakest));
  return sentences.join(" ");
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/** Every possible set of decisions. */
const ALL_DECISIONS: CouncilDecisions[] = Array.from(
  { length: 2 ** COUNCIL_FIELDS.length },
  (_, set) =>
    Object.fromEntries(
      COUNCIL_FIELDS.map((field, bit) => [field, (set & (2 ** bit)) !== 0])
    ) as CouncilDecisions
);

/** Whether the text is empty or word for word one that was generated, and so
 *  can be replaced without losing anything somebody wrote. */
export function isGeneratedRemark(
  text: string,
  results: RemarkResults,
  lang: RemarkLang
): boolean {
  const current = tidy(text);
  return (
    current === "" ||
    ALL_DECISIONS.some(
      (council) => generateRemark(results, council, lang) === current
    )
  );
}
