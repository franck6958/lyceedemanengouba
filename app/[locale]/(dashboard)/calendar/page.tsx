import { getLocale, getTranslations } from "next-intl/server";
import { schoolToday } from "@/lib/attendance";
import { COUNCIL_ROLES, INTERNAL_ROLES, requireSession } from "@/lib/auth/session";
import { CALENDAR_ROLES, getEvents } from "@/lib/events";
import { formatDate } from "@/lib/format";
import { holidayName } from "@/lib/holidays";
import { isMonth, monthDays } from "@/lib/month";
import { prisma } from "@/lib/prisma";
import { MonthCalendar } from "./month-calendar";

/** Exams, class councils and holidays, month by month. */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const profile = await requireSession();
  const { establishmentId } = profile;
  const today = schoolToday();
  const asked = (await searchParams).month;
  const month = isMonth(asked) ? asked : today.slice(0, 7);
  const days = monthDays(month);
  const from = days[0];
  const to = days.at(-1)!;
  const isStaff = INTERNAL_ROLES.includes(profile.role);
  const canManage = CALENDAR_ROLES.includes(profile.role);

  const [t, locale, events, holidays, classes, sections] = await Promise.all([
    getTranslations("calendar"),
    getLocale(),
    getEvents(profile, from, to),
    prisma.holiday.findMany({
      where: {
        establishmentId,
        startDate: { lte: new Date(to) },
        endDate: { gte: new Date(from) },
      },
      orderBy: { startDate: "asc" },
    }),
    isStaff
      ? prisma.class.findMany({
          where: { establishmentId, schoolYear: { isCurrent: true } },
          select: { id: true, name: true, sectionId: true },
          orderBy: { name: "asc" },
        })
      : [],
    canManage
      ? prisma.section.findMany({
          where: { establishmentId },
          select: { id: true, code: true },
          orderBy: { code: "desc" },
        })
      : [],
  ]);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(isStaff ? "subtitleStaff" : "subtitle")}
        </p>
      </section>
      <MonthCalendar
        month={month}
        days={days}
        today={today}
        events={events}
        holidays={holidays.map((h) => ({
          id: h.id,
          name: holidayName(h, locale),
          start: formatDate(h.startDate),
          end: formatDate(h.endDate),
        }))}
        classes={classes}
        sections={sections}
        canManage={canManage}
        canDeliberate={COUNCIL_ROLES.includes(profile.role)}
      />
    </div>
  );
}
