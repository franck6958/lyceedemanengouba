import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Bell, CalendarOff } from "lucide-react";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import {
  findRollCallClass,
  getRollCallSubjects,
  schoolTime,
  schoolToday,
} from "@/lib/attendance";
import { firstLesson, isLate } from "@/lib/gate";
import { holidayName } from "@/lib/holidays";
import { cn } from "@/lib/utils";
import { AttendanceGrid } from "./attendance-grid";

export default async function AttendancePage({
  params,
}: {
  params: Promise<{ classId: string; date: string }>;
}) {
  const { classId, date } = await params;
  const locale = await getLocale();
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );

  const klass = await findRollCallClass(profile, classId);
  if (!klass) notFound();

  if (!z.iso.date().safeParse(date).success) notFound();
  const dateObj = new Date(date);

  const [
    t,
    tHolidays,
    format,
    holiday,
    enrollments,
    absences,
    records,
    arrivals,
    { subjects, proposedId },
    start,
  ] = await Promise.all([
    getTranslations("discipline"),
    getTranslations("holidays"),
    getFormatter(),
    prisma.holiday.findFirst({
      where: {
        establishmentId: profile.establishmentId,
        startDate: { lte: dateObj },
        endDate: { gte: dateObj },
      },
      select: { name: true, nameEn: true },
    }),
    prisma.enrollment.findMany({
      where: { classId, ...IN_CLASS },
      include: {
        student: {
          include: {
            guardians: {
              include: { guardian: { include: { userLink: true } } },
              orderBy: { isPrimary: "desc" },
            },
          },
        },
      },
      orderBy: { student: { lastName: "asc" } },
    }),
    prisma.absence.findMany({ where: { classId, date: dateObj } }),
    prisma.attendanceRecord.findMany({
      where: { classId, date: dateObj },
      select: { studentId: true, late: true },
    }),
    prisma.gateArrival.findMany({
      where: {
        date: dateObj,
        student: { enrollments: { some: { classId, ...IN_CLASS } } },
      },
      select: { studentId: true, arrivedAt: true },
    }),
    getRollCallSubjects(profile, classId, date),
    firstLesson(classId, date),
  ]);

  const recordOf = new Map(records.map((r) => [r.studentId, r]));
  const arrivalOf = new Map(
    arrivals.map((a) => [a.studentId, schoolTime(a.arrivedAt)])
  );
  const absenceByStudent = new Map(absences.map((a) => [a.studentId, a]));

  // Days before roll calls were recorded only have their absences.
  const done = records.length > 0 || absences.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        href={
          date === schoolToday() ? "/discipline" : `/discipline?date=${date}`
        }
        className="inline-flex items-center gap-1.5 self-start py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <LinkPending>
          <ArrowLeft aria-hidden className="size-4" />
        </LinkPending>
        {t("back")}
      </Link>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-grad-soft p-5 sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-brand-ink">
            {t("rollCall")}
          </p>
          <h1 className="text-xl font-bold tracking-tight wrap-break-word sm:text-2xl">
            {klass.name}
          </h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {format.dateTime(dateObj, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </p>
        </div>
        <Badge
          className={cn(
            "px-3 py-1",
            done ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
          )}
        >
          {t(done ? "done" : "notDone")}
        </Badge>
      </section>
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
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Bell aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {t("parentsNotified")}
          {!profile.staffId && ` ${t("noStaffRecord")}`}
        </span>
      </p>
      <AttendanceGrid
        key={`${classId}-${date}`}
        classId={classId}
        date={date}
        subjects={subjects.map((s) => ({
          id: s.id,
          name: locale === "en" ? s.nameEn : s.nameFr,
        }))}
        proposedSubjectId={proposedId}
        done={done}
        recorded={enrollments.every((e) => recordOf.has(e.student.id))}
        initialStudents={enrollments.map((e) => {
          const absence = absenceByStudent.get(e.student.id);
          const passedAt = arrivalOf.get(e.student.id);
          return {
            id: e.student.id,
            name: `${e.student.lastName} ${e.student.firstName}`,
            absent: !!absence,
            // Until the roll call is saved, the gate tells who is late.
            late:
              !absence &&
              (recordOf.get(e.student.id)?.late ??
                (passedAt !== undefined && isLate(passedAt, start))),
            justified: absence?.justified ?? false,
            justification: absence?.justification ?? "",
            // Says nothing on days when nobody was at the gate.
            gate:
              arrivals.length > 0
                ? (passedAt ?? "missed")
                : null,
            parents: e.student.guardians.map(({ guardian }) => ({
              id: guardian.id,
              name: `${guardian.lastName} ${guardian.firstName}`,
              hasAccount: !!guardian.userLink,
            })),
          };
        })}
      />
    </div>
  );
}
