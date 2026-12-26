import type { AppLocale } from "@/i18n/routing";

/** Official /20 scale, shared by the report card and the pupil/parent portal. */
export type MentionLang = "fr" | "en";

/** Lowest average for each mention, best first. */
const MENTIONS: [number, Record<AppLocale, string>][] = [
  [18, { fr: "Excellent", en: "Excellent", es: "Excelente", zh: "优秀", de: "Ausgezeichnet", ar: "ممتاز" }],
  [16, { fr: "Très Bien", en: "Very Good", es: "Muy bien", zh: "很好", de: "Sehr gut", ar: "جيد جدًا" }],
  [14, { fr: "Bien", en: "Good", es: "Bien", zh: "良好", de: "Gut", ar: "جيد" }],
  [12, { fr: "Assez Bien", en: "Fairly Good", es: "Bastante bien", zh: "较好", de: "Befriedigend", ar: "حسن" }],
  [10, { fr: "Passable", en: "Pass", es: "Aprobado", zh: "及格", de: "Ausreichend", ar: "مقبول" }],
  [9, { fr: "Médiocre", en: "Mediocre", es: "Mediocre", zh: "欠佳", de: "Mangelhaft", ar: "دون المتوسط" }],
  [8, { fr: "Insuffisant", en: "Insufficient", es: "Insuficiente", zh: "不足", de: "Ungenügend", ar: "غير كافٍ" }],
  [5, { fr: "Faible", en: "Weak", es: "Flojo", zh: "较差", de: "Schwach", ar: "ضعيف" }],
  [0, { fr: "Très Faible", en: "Very Weak", es: "Muy flojo", zh: "很差", de: "Sehr schwach", ar: "ضعيف جدًا" }],
];

export function mentionForAverage(
  average: number | null,
  lang: AppLocale
): string | null {
  if (average === null) return null;
  return MENTIONS.find(([min]) => average >= min)?.[1][lang] ?? null;
}
