import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { schoolToday } from "@/lib/attendance";
import {
  getUpcomingHolidays,
  holidayOn,
  type HolidayPeriod,
} from "@/lib/holidays";

/** How long before a holiday the home pages start to mention it. */
const NOTICE_DAYS = 14;

async function holidayDates() {
  const format = await getFormatter();
  return ({ start, end }: HolidayPeriod) => {
    const options = { dateStyle: "long", timeZone: "UTC" } as const;
    return start === end
      ? format.dateTime(new Date(start), options)
      : format.dateTimeRange(new Date(start), new Date(end), options);
  };
}

/** The holiday under way, or the next one when it is close. */
export async function HolidayNotice({
  establishmentId,
}: {
  establishmentId: string;
}) {
  const [t, dates, holidays] = await Promise.all([
    getTranslations("holidays"),
    holidayDates(),
    getUpcomingHolidays(establishmentId),
  ]);
  const today = schoolToday();
  const limit = new Date(today);
  limit.setUTCDate(limit.getUTCDate() + NOTICE_DAYS);
  const current = holidayOn(holidays, today);
  const holiday =
    current ?? holidays.find((h) => new Date(h.start) <= limit) ?? null;
  if (!holiday) return null;

  return (
    <section className="flex items-center gap-3 rounded-2xl border bg-brand-soft px-4 py-3 sm:px-5">
      <CalendarOff aria-hidden className="size-5 shrink-0 text-brand-ink" />
      <p className="min-w-0 text-sm">
        <span className="block font-bold">{holiday.name}</span>
        <span className="block text-muted-foreground">
          {t(current ? "now" : "soon", { dates: dates(holiday) })}
        </span>
      </p>
    </section>
  );
}

/** Every holiday to come, shown with the timetables. */
export async function UpcomingHolidays({
  establishmentId,
}: {
  establishmentId: string;
}) {
  const [t, dates, holidays] = await Promise.all([
    getTranslations("holidays"),
    holidayDates(),
    getUpcomingHolidays(establishmentId),
  ]);
  if (holidays.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("upcoming")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {holidays.map((h) => (
            <li
              key={h.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-sm first:pt-0 last:pb-0"
            >
              <span className="font-semibold">{h.name}</span>
              <span className="text-muted-foreground">{dates(h)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
