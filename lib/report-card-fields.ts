import type { AppLocale } from "@/i18n/routing";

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

const YEAR_DECISION_NAMES: Record<
  Exclude<AppLocale, "fr">,
  Record<(typeof YEAR_DECISIONS)[number], string>
> = {
  en: {
    promoted: "Promoted to the next class",
    repeats: "To repeat the class",
    excluded: "Dismissed",
  },
  es: {
    promoted: "Pasa al curso siguiente",
    repeats: "Repite curso",
    excluded: "Baja del centro",
  },
  zh: { promoted: "升入下一年级", repeats: "留级", excluded: "退学" },
  de: {
    promoted: "In die nächste Klasse versetzt",
    repeats: "Wiederholt die Klasse",
    excluded: "Von der Schule verwiesen",
  },
  ar: {
    promoted: "ينتقل إلى القسم الأعلى",
    repeats: "يعيد السنة",
    excluded: "مفصول",
  },
};

/** Wording on the report card; any other stored text is printed as it is. */
export function yearDecisionText(
  decision: string | null,
  lang: AppLocale,
  gender: string | null
): string | null {
  if (!isYearDecision(decision)) return decision;
  if (lang !== "fr") {
    return YEAR_DECISION_NAMES[lang][decision];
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
