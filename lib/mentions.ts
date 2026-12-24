/** Official /20 scale, shared by the report card and the pupil/parent portal. */
export type MentionLang = "fr" | "en";

/** Lowest average for each mention, best first. */
const MENTIONS: [number, Record<MentionLang, string>][] = [
  [18, { fr: "Excellent", en: "Excellent" }],
  [16, { fr: "Très Bien", en: "Very Good" }],
  [14, { fr: "Bien", en: "Good" }],
  [12, { fr: "Assez Bien", en: "Fairly Good" }],
  [10, { fr: "Passable", en: "Pass" }],
  [9, { fr: "Médiocre", en: "Mediocre" }],
  [8, { fr: "Insuffisant", en: "Insufficient" }],
  [5, { fr: "Faible", en: "Weak" }],
  [0, { fr: "Très Faible", en: "Very Weak" }],
];

export function mentionForAverage(
  average: number | null,
  lang: MentionLang
): string | null {
  if (average === null) return null;
  return MENTIONS.find(([min]) => average >= min)?.[1][lang] ?? null;
}
