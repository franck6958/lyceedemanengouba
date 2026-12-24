/** Class council decisions, in the order of the official report card. */
export const COUNCIL_FIELDS = [
  "workBlame",
  "conductWarning",
  "conductBlame",
  "honourRoll",
  "encouragements",
  "congratulations",
] as const;

/** Conduct figures for the term, in the order of the official report card. */
export const CONDUCT_FIELDS = [
  "absenceHours",
  "unjustifiedHours",
  "detentionHours",
  "exclusionDays",
] as const;

/** End-of-year decision, stored as a code and printed on the last term's card. */
export const YEAR_DECISIONS = ["promoted", "repeats", "excluded"] as const;

export type YearDecision = (typeof YEAR_DECISIONS)[number];

export function isYearDecision(value: unknown): value is YearDecision {
  return YEAR_DECISIONS.some((d) => d === value);
}

/** Wording on the report card; any other stored text is printed as it is. */
export function yearDecisionText(
  decision: string | null,
  lang: "fr" | "en",
  gender: string | null
): string | null {
  if (!isYearDecision(decision)) return decision;
  if (lang === "en") {
    return {
      promoted: "Promoted to the next class",
      repeats: "To repeat the class",
      excluded: "Dismissed",
    }[decision];
  }
  const e = gender === "F" ? "e" : gender === "M" ? "" : "(e)";
  return {
    promoted: `Admis${e} en classe supérieure`,
    repeats: "Redouble la classe",
    excluded: `Exclu${e}`,
  }[decision];
}

export type CouncilField = (typeof COUNCIL_FIELDS)[number];
export type ConductField = (typeof CONDUCT_FIELDS)[number];
