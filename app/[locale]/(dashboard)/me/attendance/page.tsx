import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  CalendarX,
  Clock,
  CircleAlert,
  CircleCheck,
  Gavel,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { schoolDay, schoolTime } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { getAbsenceHours, resolvePortalContext } from "@/lib/portal";
import { cn } from "@/lib/utils";
import { getExcusesByDay } from "@/lib/absence-excuses";
import { getLateTotals } from "@/lib/lateness";
import { LateTerms } from "@/components/late-terms";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";
import { LessonList } from "./lesson-list";
import { ExcuseDialog } from "./excuse-dialog";

/** Latest roll calls listed; absences are all listed apart. */
const MAX_ROLL_CALLS = 10;
const MAX_ARRIVALS = 5;

export default async function MyAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, tRoles, format, locale] = await Promise.all([
    getTranslations("portal"),
    getTranslations("roles"),
    getFormatter(),
    getLocale(),
  ]);
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const [absences, sanctions, hours, rollCalls, arrivals, lates, excuses] =
    await Promise.all([
      prisma.absence.findMany({
        where: { studentId: active.id },
        orderBy: { date: "desc" },
      }),
      prisma.sanction.findMany({
        where: { studentId: active.id },
        orderBy: { date: "desc" },
      }),
      getAbsenceHours(active.id),
      prisma.attendanceRecord.findMany({
        where: { studentId: active.id },
        orderBy: { date: "desc" },
        take: MAX_ROLL_CALLS,
        select: {
          id: true,
          date: true,
          present: true,
          late: true,
          recordedAt: true,
          recordedByRole: true,
          recordedBy: {
            select: { firstName: true, lastName: true, position: true },
          },
          subject: { select: { nameFr: true, nameEn: true } },
        },
      }),
      prisma.gateArrival.findMany({
        where: { studentId: active.id },
        orderBy: { date: "desc" },
        take: MAX_ARRIVALS,
        select: { id: true, date: true, arrivedAt: true },
      }),
      getLateTotals(active.id),
      getExcusesByDay(active.id),
    ]);
  const day = (date: Date) => date.toISOString().slice(0, 10);
  // Lesson by lesson, for the days listed.
  const lessons =
    rollCalls.length === 0
      ? []
      : await prisma.lessonAttendance.findMany({
          where: {
            studentId: active.id,
            rollCall: { date: { in: rollCalls.map((r) => r.date) } },
          },
          select: {
            present: true,
            late: true,
            rollCall: {
              select: {
                id: true,
                date: true,
                startTime: true,
                endTime: true,
                subject: { select: { nameFr: true, nameEn: true } },
              },
            },
          },
          orderBy: { rollCall: { startTime: "asc" } },
        });
  // Days still to be explained: neither justified nor waiting for an answer.
  const toExplain = absences
    .filter(
      (a) => !a.justified && excuses.get(day(a.date))?.status !== "pending",
    )
    .map((a) => day(a.date));
  const unjustified = absences.filter((a) => !a.justified).length;

  const formatHours = (value: number | null) =>
    value === null ? "—" : `${format.number(value)} h`;
  // Calendar dates are stored at midnight UTC.
  const longDate = (date: Date) =>
    format.dateTime(date, { dateStyle: "full", timeZone: "UTC" });

  /** "PROF Jean · Mathématiques", or the position of other staff. */
  const takenBy = (r: (typeof rollCalls)[number]) =>
    [
      r.recordedBy && `${r.recordedBy.lastName} ${r.recordedBy.firstName}`,
      r.subject
        ? locale === "en"
          ? r.subject.nameEn
          : r.subject.nameFr
        : r.recordedByRole &&
          ((r.recordedByRole !== "enseignant" && r.recordedBy?.position) ||
            (r.recordedByRole === "super_admin"
              ? t("attendance.administration")
              : tRoles(r.recordedByRole))),
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader
        title={t("attendance.title")}
        students={students}
        active={active}
      />

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Figure
          icon={CalendarX}
          label={t("attendance.absences")}
          value={absences.length}
        />
        <Figure
          icon={CircleAlert}
          label={t(
            unjustified === 1
              ? "attendance.unjustified"
              : "attendance.hoursUnjustified",
          )}
          value={unjustified}
          alert={unjustified > 0}
        />
        <Figure
          icon={Clock}
          label={t("attendance.lates")}
          value={lates.total}
        />
        <Figure
          icon={Gavel}
          label={t("attendance.sanctions")}
          value={sanctions.length}
          alert={sanctions.length > 0}
        />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-6">
          {arrivals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("attendance.gate")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y">
                  {arrivals.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <p className="text-sm font-semibold first-letter:uppercase">
                        {longDate(a.date)}
                      </p>
                      <p className="shrink-0 font-bold tabular-nums">
                        {schoolTime(a.arrivedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {rollCalls.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("attendance.rollCalls")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y">
                  {rollCalls.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold first-letter:uppercase">
                          {longDate(r.date)}
                        </p>
                        <p className="mt-0.5 text-sm wrap-break-word text-muted-foreground">
                          {t("attendance.takenAt", {
                            // Entered on another day: say which one.
                            time: format.dateTime(r.recordedAt, {
                              ...(schoolDay(r.recordedAt) ===
                              r.date.toISOString().slice(0, 10)
                                ? {}
                                : { day: "numeric", month: "short" }),
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Africa/Douala",
                            }),
                          })}
                        </p>
                        {takenBy(r) && (
                          <p className="text-sm wrap-break-word text-muted-foreground">
                            {takenBy(r)}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={r.present ? "default" : "destructive"}
                        className={cn(
                          "shrink-0 px-3 py-1",
                          r.present &&
                            (r.late
                              ? "bg-warning/10 text-warning"
                              : "bg-success/10 text-success"),
                        )}
                      >
                        {t(
                          r.late
                            ? "attendance.late"
                            : r.present
                              ? "attendance.present"
                              : "attendance.absent",
                        )}
                      </Badge>
                      <LessonList
                        lessons={lessons
                          .filter((l) => day(l.rollCall.date) === day(r.date))
                          .map(({ present, late, rollCall }) => ({
                            id: rollCall.id,
                            hours: `${rollCall.startTime} – ${rollCall.endTime}`,
                            subject: rollCall.subject
                              ? locale === "en"
                                ? rollCall.subject.nameEn
                                : rollCall.subject.nameFr
                              : null,
                            status: !present
                              ? "absent"
                              : late
                                ? "late"
                                : "present",
                          }))}
                      />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{t("attendance.absences")}</CardTitle>
            </CardHeader>
            <CardContent>
              {absences.length === 0 ? (
                <AllClear text={t("attendance.noAbsences")} />
              ) : (
                <ul className="flex flex-col divide-y">
                  {absences.map((a) => {
                    const excuse = a.justified
                      ? undefined
                      : excuses.get(day(a.date));
                    return (
                      <li
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold first-letter:uppercase">
                            {longDate(a.date)}
                          </p>
                          {a.justification && (
                            <p className="mt-0.5 text-sm break-words text-muted-foreground">
                              {a.justification}
                            </p>
                          )}
                          {excuse && (
                            <p className="mt-0.5 text-sm break-words text-muted-foreground">
                              {t(`excuse.${excuse.status}`)}
                              {excuse.reply && ` : ${excuse.reply}`}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              a.justified || excuse?.status === "pending"
                                ? "default"
                                : "destructive"
                            }
                            className={cn(
                              "px-3 py-1",
                              a.justified
                                ? "bg-success/10 text-success"
                                : excuse?.status === "pending" &&
                                    "bg-warning/10 text-warning",
                            )}
                          >
                            {t(
                              a.justified
                                ? "attendance.justified"
                                : excuse?.status === "pending"
                                  ? "excuse.waiting"
                                  : "attendance.unjustified",
                            )}
                          </Badge>
                          {profile.role === "parent" &&
                            toExplain.includes(day(a.date)) && (
                              <ExcuseDialog
                                studentId={active.id}
                                studentName={active.firstName}
                                date={day(a.date)}
                                days={toExplain}
                              />
                            )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {lates.total > 0 && lates.terms && (
            <Card>
              <CardHeader>
                <CardTitle>{t("attendance.latesByTerm")}</CardTitle>
              </CardHeader>
              <CardContent>
                <LateTerms terms={lates.terms} />
              </CardContent>
            </Card>
          )}
          {hours.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("attendance.hours")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y">
                  {hours.map((h) => (
                    <li
                      key={h.termId}
                      className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{h.term}</p>
                        {h.unjustified !== null && (
                          <p
                            className={cn(
                              "mt-0.5 text-xs font-medium",
                              h.unjustified > 0
                                ? "text-destructive"
                                : "text-muted-foreground",
                            )}
                          >
                            {t("attendance.hoursUnjustified")} ·{" "}
                            {formatHours(h.unjustified)}
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 text-right">
                        <span className="block text-xs text-muted-foreground">
                          {t("attendance.hoursTotal")}
                        </span>
                        <span className="text-lg font-bold tracking-tight tabular-nums">
                          {formatHours(h.total)}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("attendance.sanctions")}</CardTitle>
            </CardHeader>
            <CardContent>
              {sanctions.length === 0 ? (
                <AllClear text={t("attendance.noSanctions")} />
              ) : (
                <ul className="flex flex-col divide-y">
                  {sanctions.map((s) => (
                    <li key={s.id} className="py-3.5 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold break-words">
                        {s.type}
                      </p>
                      <p className="mt-0.5 text-sm break-words text-muted-foreground">
                        {s.reason}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground first-letter:uppercase">
                        {longDate(s.date)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** A count; `alert` marks one that needs the parent's attention. */
function Figure({
  icon: Icon,
  label,
  value,
  alert = false,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  alert?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:gap-4 sm:p-5",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-2xl",
          alert ? "bg-destructive/10 text-destructive" : "chip-lavender",
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col-reverse">
        <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
        <dd
          className={cn(
            "text-2xl font-bold tracking-tight",
            alert && "text-destructive",
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}

function AllClear({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-3 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium">
      <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
      {text}
    </p>
  );
}
