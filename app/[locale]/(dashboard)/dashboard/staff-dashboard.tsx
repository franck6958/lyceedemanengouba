import { cache, Suspense } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronRight, CircleCheck, Clock } from "lucide-react";
import { HolidayNotice } from "@/components/holidays";
import { EventNotice } from "@/components/school-events";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { schoolToday } from "@/lib/attendance";
import {
  ADMIN_ROLES,
  COUNCIL_ROLES,
  REGISTRAR_ROLES,
  type SessionProfile,
  type UserRole,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getRollCallsOfTheDay } from "@/lib/school-day";
import { computeEstablishmentStats } from "@/lib/stats";
import { getPendingExcuseCount } from "@/lib/teacher-attendance/queries";
import { DECIDERS, FOLLOWERS } from "@/lib/teacher-attendance/rules";
import { cn } from "@/lib/utils";
import { HomeHeader, HomeTile, SectionTitle, type Tone } from "./home-parts";

// The figures, the to-do list and the class list all need it.
const rollCallsOfTheDay = cache(getRollCallsOfTheDay);

/** What each role comes to do most often, in its own words. */
const TASKS: {
  key:
    | "live"
    | "students"
    | "payments"
    | "grades"
    | "reportCards"
    | "timetable"
    | "announce"
    | "accounts";
  href: string;
  icon: string;
  roles: UserRole[];
}[] = [
  {
    key: "live",
    href: "/live",
    icon: "live",
    roles: COUNCIL_ROLES,
  },
  {
    key: "students",
    href: "/students",
    icon: "students",
    roles: ["super_admin", "direction", "secretariat", "censeur"],
  },
  { key: "payments", href: "/fees", icon: "fees", roles: ADMIN_ROLES },
  { key: "grades", href: "/grades", icon: "grades", roles: ADMIN_ROLES },
  {
    key: "reportCards",
    href: "/classes",
    icon: "settingsAudit",
    roles: ["super_admin", "direction", "censeur"],
  },
  {
    key: "timetable",
    href: "/timetable",
    icon: "timetable",
    roles: ["secretariat", "censeur"],
  },
  {
    key: "announce",
    href: "/announcements",
    icon: "announcements",
    roles: ["super_admin", "direction", "secretariat", "censeur"],
  },
  {
    key: "accounts",
    href: "/settings/users",
    icon: "settingsUsers",
    roles: ADMIN_ROLES,
  },
];

/**
 * Home of the administration: the school in a few figures, what is waiting for
 * someone, today's roll call, and the usual tasks.
 */
export async function StaffDashboard({
  profile,
  name,
}: {
  profile: SessionProfile;
  name: string;
}) {
  const [t, tRoles, year] = await Promise.all([
    getTranslations("dashboard.staff"),
    getTranslations("roles"),
    prisma.schoolYear.findFirst({
      where: { establishmentId: profile.establishmentId, isCurrent: true },
      select: { label: true, startDate: true },
    }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <HomeHeader
        name={name}
        detail={[
          tRoles(profile.role),
          year ? t("year", { year: year.label }) : t("noYear"),
        ].join(" · ")}
        action={t("messages")}
      />
      <HolidayNotice establishmentId={profile.establishmentId} />
      <EventNotice profile={profile} />

      <section className="flex flex-col gap-4">
        <SectionTitle title={t("figuresTitle")} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Suspense
            fallback={Array.from({ length: 4 }, (_, n) => (
              <Skeleton key={n} className="h-28 rounded-xl" />
            ))}
          >
            <Figures profile={profile} />
          </Suspense>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-6">
        <div className="flex min-w-0 flex-col gap-8">
          <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
            <ToDo profile={profile} yearStart={year?.startDate ?? null} />
          </Suspense>
          <section className="flex flex-col gap-4">
            <SectionTitle title={t("tasksTitle")} />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {TASKS.filter((task) => task.roles.includes(profile.role)).map(
                ({ key, href, icon }) => {
                  const Icon = navIcon(icon);
                  return (
                    <li key={key}>
                      <Link
                        href={href}
                        className="flex h-full items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:border-primary/65 hover:bg-brand-soft"
                      >
                        <LinkPending>
                          <Icon
                            aria-hidden
                            className="size-5 shrink-0 text-brand-ink"
                          />
                        </LinkPending>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold">
                            {t(`tasks.${key}.title`)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t(`tasks.${key}.text`)}
                          </span>
                        </span>
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </Link>
                    </li>
                  );
                }
              )}
            </ul>
          </section>
        </div>
        <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
          <RollCalls establishmentId={profile.establishmentId} />
        </Suspense>
      </div>
    </div>
  );
}

async function Figures({ profile }: { profile: SessionProfile }) {
  const [t, format, stats, rollCalls] = await Promise.all([
    getTranslations("dashboard.staff"),
    getFormatter(),
    computeEstablishmentStats(profile.establishmentId),
    rollCallsOfTheDay(profile.establishmentId),
  ]);
  const percent = (value: number | null) =>
    value === null
      ? "—"
      : format.number(value / 100, {
          style: "percent",
          maximumFractionDigits: 0,
        });
  const isAdmin = ADMIN_ROLES.includes(profile.role);
  const enrolled = stats.classStats.reduce((sum, c) => sum + c.studentCount, 0);
  const planned = rollCalls.classes.length;
  const remaining = planned - rollCalls.done;
  const owed = Math.max(0, stats.feesDue - stats.feesPaid);

  const students = {
    href: "/students",
    icon: "students",
    label: t("students"),
    value: format.number(enrolled),
    note: t("inClasses", { count: stats.classStats.length }),
    tone: "neutral" as Tone,
  };
  const rollCall = {
    href: "/discipline",
    icon: "discipline",
    label: t("rollCall"),
    value:
      planned === 0
        ? t(rollCalls.holiday ? "onHoliday" : "noLessons")
        : t("doneOf", { done: rollCalls.done, total: planned }),
    note:
      planned === 0
        ? (rollCalls.holiday?.name ?? t("nothingToday"))
        : rollCalls.done > 0
          ? t("absent", { count: rollCalls.absent })
          : t("notStarted"),
    tone: (planned === 0 ? "neutral" : remaining > 0 ? "warning" : "good") as Tone,
  };
  const passing = {
    href: isAdmin ? "/stats" : "/classes",
    icon: "stats",
    label: t("passing"),
    value: percent(stats.overallPassRate),
    note: t(stats.overallPassRate === null ? "noGrades" : "passingNote"),
    tone: "neutral" as Tone,
  };
  const fees = {
    href: "/fees",
    icon: "fees",
    label: t("fees"),
    value: percent(stats.feeCollectionRate),
    note:
      stats.feeCollectionRate === null
        ? t("noFees")
        : owed > 0
          ? t("owed", { amount: format.number(owed) })
          : t("allPaid"),
    tone: (stats.feeCollectionRate === null
      ? "neutral"
      : owed > 0
        ? "warning"
        : "good") as Tone,
  };
  const justified = {
    href: "/discipline",
    icon: "discipline",
    label: t("justified"),
    value: percent(stats.absenceJustificationRate),
    note: t(
      stats.absenceJustificationRate === null ? "noAbsences" : "justifiedNote"
    ),
    tone: "neutral" as Tone,
  };
  const classes = {
    href: "/classes",
    icon: "classes",
    label: t("classes"),
    value: format.number(stats.classStats.length),
    note: t("seeClasses"),
    tone: "neutral" as Tone,
  };

  const figures =
    profile.role === "censeur"
      ? [students, rollCall, passing, justified]
      : profile.role === "secretariat"
        ? [students, rollCall, justified, classes]
        : [students, rollCall, passing, fees];

  return figures.map(({ icon, ...figure }) => (
    <HomeTile
      key={figure.label}
      icon={navIcon(icon)}
      {...figure}
      standalone
    />
  ));
}

/** Only what waits for this role; nothing is listed at zero. */
async function ToDo({
  profile,
  yearStart,
}: {
  profile: SessionProfile;
  yearStart: Date | null;
}) {
  const { establishmentId, role } = profile;
  const isAdmin = ADMIN_ROLES.includes(role);
  const isRegistrar = REGISTRAR_ROLES.includes(role);

  const [
    t,
    rollCalls,
    requests,
    unplaced,
    withoutTeacher,
    holidays,
    teacherAbsences,
    teacherExcuses,
  ] = await Promise.all([
    getTranslations("dashboard.staff"),
    rollCallsOfTheDay(establishmentId),
    isAdmin ? prisma.accountRequest.count({ where: { establishmentId } }) : 0,
    // Never placed in any class: pupils who left the school do not count.
    isRegistrar
      ? prisma.student.count({
          where: { establishmentId, enrollments: { none: {} } },
        })
      : 0,
    isRegistrar
      ? prisma.class.count({
          where: {
            establishmentId,
            schoolYear: { isCurrent: true },
            mainTeacherId: null,
          },
        })
      : 0,
    isAdmin && yearStart
      ? prisma.holiday.count({
          where: { establishmentId, endDate: { gte: yearStart } },
        })
      : null,
    FOLLOWERS.includes(role)
      ? prisma.teacherSession.count({
          where: {
            establishmentId,
            status: "to_confirm",
            date: new Date(schoolToday()),
          },
        })
      : 0,
    DECIDERS.includes(role) ? getPendingExcuseCount(establishmentId) : 0,
  ]);

  const items = [
    {
      key: "year" as const,
      count: isAdmin && !yearStart ? 1 : 0,
      href: "/settings/establishment",
      icon: "settingsEstablishment",
    },
    {
      key: "requests" as const,
      count: requests,
      href: "/settings/users",
      icon: "settingsUsers",
    },
    {
      key: "teacherAbsences" as const,
      count: teacherAbsences,
      href: "/teacher-attendance",
      icon: "teacherAttendance",
    },
    {
      key: "teacherExcuses" as const,
      count: teacherExcuses,
      href: "/teacher-attendance/excuses",
      icon: "teacherAttendance",
    },
    {
      key: "rollCalls" as const,
      count: rollCalls.classes.length - rollCalls.done,
      href: "/discipline",
      icon: "discipline",
    },
    {
      key: "unplaced" as const,
      count: unplaced,
      href: "/students",
      icon: "students",
    },
    {
      key: "withoutTeacher" as const,
      count: withoutTeacher,
      href: "/classes",
      icon: "classes",
    },
    {
      key: "holidays" as const,
      count: holidays === 0 ? 1 : 0,
      href: "/settings/establishment",
      icon: "timetable",
    },
  ].filter((item) => item.count > 0);

  return (
    <section className="flex flex-col gap-4">
      <SectionTitle title={t("toDoTitle")} />
      {items.length === 0 ? (
        <PortalEmpty message={t("toDoEmpty")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {items.map(({ key, count, href, icon }) => {
            const Icon = navIcon(icon);
            return (
              <li key={key}>
                <Link
                  href={href}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
                >
                  <LinkPending>
                    <Icon
                      aria-hidden
                      className="size-5 shrink-0 text-brand-ink"
                    />
                  </LinkPending>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">
                      {t(`toDo.${key}.title`, { count })}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`toDo.${key}.text`)}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function RollCalls({ establishmentId }: { establishmentId: string }) {
  const [t, { date, classes, holiday }] = await Promise.all([
    getTranslations("dashboard.staff"),
    rollCallsOfTheDay(establishmentId),
  ]);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={t("rollCallsTitle")}
        href="/discipline"
        link={t("rollCallsLink")}
      />
      {classes.length === 0 ? (
        <PortalEmpty
          message={
            holiday
              ? t("rollCallsHoliday", { name: holiday.name })
              : t("rollCallsEmpty")
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-3 shadow-sm sm:grid-cols-3 sm:p-4">
          {classes.map((c) => {
            const Icon = c.done ? CircleCheck : Clock;
            return (
              <li key={c.id}>
                <Link
                  href={`/discipline/${c.id}/${date}`}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-brand-soft"
                >
                  <LinkPending>
                    <Icon
                      aria-hidden
                      className={cn(
                        "size-4 shrink-0",
                        c.done ? "text-success" : "text-warning"
                      )}
                    />
                  </LinkPending>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.done
                        ? t("absent", { count: c.absent })
                        : t("rollCallToDo")}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
