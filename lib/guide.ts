import data from "./guide.json";

/** Languages the guide was written in, each in its own file. */
export type GuideLocale = keyof typeof data;

/** The pages, size and chapters of a file, noted when it was exported. */
export const getGuide = (locale: string) => data[locale === "en" ? "en" : "fr"];

export const guideFile = (locale: GuideLocale) =>
  `/guide/lymankong-guide-${locale}.pdf`;

/** Picture of a page of the guide; page 1 is its cover. */
export const guidePicture = (locale: string, page: number) =>
  `/guide/${locale === "en" ? "en" : "fr"}-${page}.webp`;
