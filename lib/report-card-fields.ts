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

export type CouncilField = (typeof COUNCIL_FIELDS)[number];
export type ConductField = (typeof CONDUCT_FIELDS)[number];
