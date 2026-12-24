import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CalendarOff, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { rollCallClassFilter, schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { holidayName } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";
import { RollCallBoard } from "./roll-call-board";

export default async function DisciplinePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );
  const { establishmentId } = profile;
  const today = schoolToday();
  const requested = z.iso.date().safeParse((await searchParams).date);
  const date = requested.success ? requested.data : today;
  const day = new Date(date);

  const [t, tHolidays, tSections, format, locale, holiday, classes, sanctions] =
    await Promise.all([
      getTranslations("discipline"),
      getTranslations("holidays"),
      getTranslations("sections"),
      getFormatter(),
      getLocale(),
      prisma.holiday.findFirst({
        where: {
          establishmentId,
          startDate: { lte: day },
          endDate: { gte: day },
        },
        select: { name: true, nameEn: true },
      }),
      prisma.class.findMany({
        where: {
          ...rollCallClassFilter(profile),
          schoolYear: { isCurrent: true },
        },
        select: {
          id: true,
          name: true,
          section: { select: { code: true } },
          _count: {
            select: {
              attendance: { where: { date: day } },
              absences: { where: { date: day } },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.sanction.findMany({
        where: { student: { establishmentId } },
        select: {
          id: true,
          type: true,
          reason: true,
          date: true,
          student: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { date: "desc" },
        take: 20,
      }),
    ]);

  const groups = (["FR", "EN"] as const)
    .map((code) => ({
      label: tSections(code),
      classes: classes
        .filter((c) => c.section.code === code)
        .map(({ id, name, _count }) => ({
          id,
          name,
          // Days before roll calls were recorded only have their absences.
          done: _count.attendance > 0 || _count.absences > 0,
          absent: _count.absences,
        })),
    }))
    .filter((group) => group.classes.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold tracking-tight">{t("rollCall")}</h2>
        {classes.length === 0 ? (
          <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-sm">
            {t(profile.role === "enseignant" ? "noClassTeacher" : "noClass")}
          </p>
        ) : (
          <>
            {holiday && (
              <Alert>
                <CalendarOff className="text-warning" />
                <AlertDescription className="text-foreground">
                  {tHolidays("rollCallWarning", {
                    name: holidayName(holiday, locale),
                  })}
                </AlertDescription>
              </Alert>
            )}
            <RollCallBoard date={date} today={today} groups={groups} />
          </>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{t("sanctions")}</h2>
          <p className="text-sm text-muted-foreground">{t("sanctionsHint")}</p>
        </div>
        {sanctions.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-sm">
            <ShieldCheck aria-hidden className="size-7 text-success" />
            {t("noSanction")}
          </div>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
            {sanctions.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/students/${s.student.id}?tab=life`}
                  className="flex flex-col gap-1.5 px-5 py-4 transition-colors hover:bg-table-row-hover sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold wrap-break-word">
                      {s.student.lastName} {s.student.firstName}
                    </span>
                    <span className="block text-sm wrap-break-word text-muted-foreground">
                      {s.reason}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 sm:max-w-[45%] sm:justify-end">
                    <Badge
                      variant="destructive"
                      className="max-w-full shrink px-3 py-1 whitespace-normal"
                    >
                      {s.type}
                    </Badge>
                    <time
                      dateTime={s.date.toISOString().slice(0, 10)}
                      className="text-xs text-muted-foreground"
                    >
                      {format.dateTime(s.date, {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      })}
                    </time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
