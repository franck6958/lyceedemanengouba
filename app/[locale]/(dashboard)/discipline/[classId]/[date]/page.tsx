import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Bell, CalendarOff } from "lucide-react";
import { z } from "zod";
import { Link, redirect } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import {
  findRollCallClass,
  getDayLessons,
  getRollCallSubjects,
  schoolTime,
  schoolToday,
} from "@/lib/attendance";
import { pickLesson } from "@/lib/day-attendance";
import { firstLesson, isLate } from "@/lib/gate";
import { holidayName } from "@/lib/holidays";
import { cn } from "@/lib/utils";
import { LessonTabs } from "./lesson-tabs";
import { AttendanceGrid } from "./attendance-grid";
import { RollCallHelp } from "./roll-call-help";
import { localName } from "@/lib/names";

export default async function AttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; date: string }>;
  searchParams: Promise<{ at?: string | string[] }>;
}) {
  const [{ classId, date }, { at }] = await Promise.all([params, searchParams]);
  const locale = await getLocale();
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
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
    { lessons, wholeDay },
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
    getDayLessons(classId, date),
  ]);

  const isToday = date === schoolToday();
  const lesson = wholeDay
    ? undefined
    : pickLesson(lessons, {
        at: typeof at === "string" ? at : undefined,
        now: isToday ? schoolTime(new Date()) : null,
        staffId: profile.staffId,
      });
  // Named in the address, so that saving does not move on to another lesson.
  if (lesson && lesson.startTime !== at) {
    redirect({
      href: `/discipline/${classId}/${date}?at=${lesson.startTime}`,
      locale,
    });
  }
  // The lesson called before this one: who was missing then probably still is.
  const before = lesson
    ? lessons.findLast((l) => l.call && l.startTime < lesson.startTime)?.call
    : undefined;
  const missedBefore = new Set(
    before?.entries.filter((e) => !e.present).map((e) => e.studentId)
  );

  const recordOf = new Map(
    lesson
      ? lesson.call?.entries.map((e) => [e.studentId, e] as const)
      : records.map((r) => [r.studentId, r] as const)
  );
  const arrivalOf = new Map(
    arrivals.map((a) => [a.studentId, schoolTime(a.arrivedAt)])
  );
  const absenceByStudent = new Map(absences.map((a) => [a.studentId, a]));

  // Days before roll calls were recorded only have their absences.
  const done = lesson
    ? !!lesson.call
    : records.length > 0 || absences.length > 0;

  const statusOf = (studentId: string, passedAt: string | undefined) => {
    const absence = absenceByStudent.get(studentId);
    if (!lesson) {
      return {
        absent: !!absence,
        // Until the roll call is saved, the gate tells who is late.
        late:
          !absence &&
          (recordOf.get(studentId)?.late ??
            (passedAt !== undefined && isLate(passedAt, start))),
        justified: absence?.justified ?? false,
        justification: absence?.justification ?? "",
      };
    }
    const saved = lesson.call?.entries.find((e) => e.studentId === studentId);
    if (saved) {
      return {
        absent: !saved.present,
        late: saved.late,
        justified: saved.justified,
        justification: saved.justification ?? "",
      };
    }
    const absent = missedBefore.has(studentId);
    return {
      absent,
      // At the gate after this lesson had started, whichever it is.
      late:
        !absent && passedAt !== undefined && isLate(passedAt, lesson.startTime),
      // Already explained for the day.
      justified: absence?.justified ?? false,
      justification: absence?.justification ?? "",
    };
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        href={
          isToday ? "/discipline" : `/discipline?date=${date}`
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
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            className={cn(
              "px-3 py-1",
              done ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
            )}
          >
            {t(done ? "done" : "notDone")}
          </Badge>
          <RollCallHelp />
        </div>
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
          {t(lesson ? "parentsNotifiedLesson" : "parentsNotified")}
          {!profile.staffId && ` ${t("noStaffRecord")}`}
        </span>
      </p>
      {lesson && (
        <LessonTabs
          href={`/discipline/${classId}/${date}`}
          lessons={lessons}
          current={lesson.startTime}
        />
      )}
      <AttendanceGrid
        key={`${classId}-${date}-${lesson?.startTime}`}
        classId={classId}
        date={date}
        lesson={
          lesson && {
            startTime: lesson.startTime,
            // Whoever gives the lesson is there.
            teacher:
              lesson.teacher && lesson.teacher.id !== profile.staffId
                ? `${lesson.teacher.lastName} ${lesson.teacher.firstName}`
                : null,
            teacherAbsent: lesson.call?.teacherAbsent ?? false,
          }
        }
        subjects={(lesson ? [] : subjects).map((s) => ({
          id: s.id,
          name: localName(s, locale),
        }))}
        proposedSubjectId={proposedId}
        done={done}
        recorded={enrollments.every((e) => recordOf.has(e.student.id))}
        initialStudents={enrollments.map((e) => {
          const passedAt = arrivalOf.get(e.student.id);
          return {
            id: e.student.id,
            name: `${e.student.lastName} ${e.student.firstName}`,
            ...statusOf(e.student.id, passedAt),
            missedBefore: missedBefore.has(e.student.id),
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
