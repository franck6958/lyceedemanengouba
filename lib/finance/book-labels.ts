import type { useFormatter, useTranslations } from "next-intl";
import { isCategory } from "./categories";
import type { BookLine, Period } from "./book";
import { isMethod } from "./methods";

type Format = Pick<ReturnType<typeof useFormatter>, "dateTime">;

/** "Versement · NGONO Paul", for the screens and the exports. */
export const lineLabel = (
  t: ReturnType<typeof useTranslations<"accounting">>,
  line: Pick<BookLine, "kind" | "text">
) => [t(`kinds.${line.kind}`), line.text].filter(Boolean).join(" · ");

export const methodLabel = (
  t: ReturnType<typeof useTranslations<"paymentMethods">>,
  method: string | null
) => (method === null ? "" : isMethod(method) ? t(method) : method);

export const categoryLabel = (
  t: ReturnType<typeof useTranslations<"expenseCategories">>,
  category: string
) => (isCategory(category) ? t(category) : category);

/** Days of the book have no time of their own. */
export const bookDay = (format: Format, day: Date | string) =>
  format.dateTime(new Date(day), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });

export const periodLabel = (format: Format, { from, to }: Period) =>
  from === to
    ? bookDay(format, from)
    : `${bookDay(format, from)} – ${bookDay(format, to)}`;

export const monthLabel = (format: Format, month: string) =>
  format.dateTime(new Date(`${month}-01`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
