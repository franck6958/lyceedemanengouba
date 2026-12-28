import { getLocale, getTranslations } from "next-intl/server";
import { CalendarOff, ScanLine, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { rollCallClassFilter, schoolTime, schoolToday } from "@/lib/attendance";
import { rollCallProgress } from "@/lib/day-attendance";
import { COUNCIL_ROLES, requireRole } from "@/lib/auth/session";
import { countArrivals, GATE_ROLES } from "@/lib/gate";
import { holidayName } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";
import { canViewClassCards } from "@/lib/school-cards";
import { visibleStudents } from "@/lib/student-access";
import { studentPhotoUrl } from "@/lib/student-photo";
import { PendingExcuses } from "./pending-excuses";
import { RecentSanctions } from "./recent-sanctions";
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
    "enseignant"
  );
  const { establishmentId } = profile;
  const today = schoolToday();
  const requested = z.iso.date().safeParse((await searchParams).date);
  const date = requested.success ? requested.data : today;
  const day = new Date(date);

  const atGate = GATE_ROLES.includes(profile.role);
  const [t, tHolidays, tSections, locale, holiday, classes, sanctions, arrivals] =
    await Promise.all([
      getTranslations("discipline"),
      getTranslations("holidays"),
      getTranslations("sections"),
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
          lessons: {
            where: { dayOfWeek: day.getUTCDay() },
            select: {
              startTime: true,
              endTime: true,
              subjectId: true,
              staffId: true,
            },
          },
          lessonRollCalls: {
            where: { date: day },
            select: {
              startTime: true,
              entries: { where: { present: false }, select: { studentId: true } },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.sanction.findMany({
        where: { student: visibleStudents(profile) },
        select: {
          id: true,
          type: true,
          reason: true,
          date: true,
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              photo: { select: { updatedAt: true } },
              enrollments: {
                where: { schoolYear: { isCurrent: true } },
                select: { class: { select: { name: true, mainTeacherId: true } } },
              },
            },
          },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 24,
      }),
      atGate ? countArrivals(establishmentId, today) : 0,
    ]);

  const groups = (["FR", "EN"] as const)
    .map((code) => ({
      label: tSections(code),
      classes: classes
        .filter((c) => c.section.code === code)
        .map(({ id, name, _count, lessons, lessonRollCalls }) => {
          // Days before roll calls were recorded only have their absences.
          const recorded = _count.attendance > 0 || _count.absences > 0;
          return {
            id,
            name,
            ...rollCallProgress({
              lessons: holiday ? [] : lessons,
              calls: lessonRollCalls.map((c) => c.startTime),
              recorded,
              now: date === today ? schoolTime(new Date()) : null,
            }),
            absent:
              lessonRollCalls.length > 0
                ? new Set(
                    lessonRollCalls.flatMap((c) =>
                      c.entries.map((e) => e.studentId)
                    )
                  ).size
                : _count.absences,
          };
        }),
    }))
    .filter((group) => group.classes.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {atGate && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:w-full">
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href="/discipline/gate">
                <ScanLine />
                {t("gate")}
              </Link>
            </Button>
            {arrivals > 0 && (
              <p className="text-sm font-semibold">
                {t("gateArrivals", { count: arrivals })}
              </p>
            )}
          </div>
        )}
      </section>

      {COUNCIL_ROLES.includes(profile.role) && (
        <PendingExcuses establishmentId={establishmentId} />
      )}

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
          <RecentSanctions
            sanctions={sanctions.map(({ student, ...sanction }) => {
              const { enrollments, photo, ...person } = student;
              const klass = enrollments[0]?.class ?? null;
              const photoVersion = photo?.updatedAt.getTime() ?? null;
              return {
                ...sanction,
                student: {
                  id: person.id,
                  firstName: person.firstName,
                  lastName: person.lastName,
                  className: klass?.name ?? null,
                  photoUrl:
                    photoVersion === null ||
                    canViewClassCards(profile, klass ?? { mainTeacherId: null })
                      ? studentPhotoUrl({ ...person, photoVersion })
                      : null,
                },
              };
            })}
          />
        )}
      </section>
    </div>
  );
}
