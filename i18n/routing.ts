import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["fr", "en", "es", "zh", "de", "ar"],
  defaultLocale: "fr",
});

export type AppLocale = (typeof routing.locales)[number];

/** Each language in its own words, for those who read no other. */
export const LANGUAGE_NAMES: Record<AppLocale, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
  zh: "中文",
  de: "Deutsch",
  ar: "العربية",
};

/** What is stored or comes from an address; French when it is not known. */
export const toLocale = (value: unknown): AppLocale =>
  routing.locales.find((locale) => locale === value) ?? routing.defaultLocale;

export const isRtl = (locale: string) => locale === "ar";
