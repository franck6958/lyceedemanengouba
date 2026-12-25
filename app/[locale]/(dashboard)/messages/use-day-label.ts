import { useFormatter, useNow, useTranslations } from "next-intl";
import { TIME_ZONE } from "@/lib/messaging-types";

const DAY_MS = 86_400_000;

/** Calendar day at the school, as a count of days. */
function dayNumber(date: Date): number {
  return (
    Date.parse(
      new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date)
    ) / DAY_MS
  );
}

/** "Today", "Yesterday", then the weekday or the date. */
export function useDayLabel() {
  const t = useTranslations("messages");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  return (date: Date, length: "short" | "long") => {
    const ago = dayNumber(now) - dayNumber(date);
    if (ago <= 0) return t("today");
    if (ago === 1) return t("yesterday");
    if (length === "short") {
      return format.dateTime(
        date,
        ago < 7
          ? { weekday: "short", timeZone: TIME_ZONE }
          : { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: TIME_ZONE }
      );
    }
    return format.dateTime(date, { dateStyle: "full", timeZone: TIME_ZONE });
  };
}
