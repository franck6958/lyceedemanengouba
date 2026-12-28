import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { CircleCheck, ClipboardCheck, DoorOpen, QrCode } from "lucide-react";
import { HolidayNotice } from "@/components/holidays";
import { StudentAlerts } from "@/components/student-alerts";
import { EventNotice } from "@/components/school-events";
import { LinkPending } from "@/components/link-pending";
import { navIcon } from "@/components/nav-icons";
import { PortalEmpty } from "@/components/portal-empty";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { schoolTime, schoolToday } from "@/lib/attendance";
import type { SessionProfile } from "@/lib/auth/session";
import { classHref } from "@/lib/briefcase/class-rules";
import { getUpcomingHolidays, holidayOn } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";
import { getOwnName } from "@/lib/user-name";
import { getTeacherClasses, type TeacherClass } from "@/lib/teacher";
import { getSettings } from "@/lib/teacher-attendance/planned";
import { EXPLAINABLE, follows } from "@/lib/teacher-attendance/rules";
import { getTeacherLessons, type TeacherLesson } from "@/lib/timetable";
import {
  HomeHeader,
  HomeTile,
  LatestAnnouncements,
  NextLessons,
  SectionTitle,
} from "./home-parts";
import { localName } from "@/lib/names";

const rollCallHref = (classId: string) =>
  `/discipline/${classId}/${schoolToday()}`;

/**
 * Teachers' home: today's lessons with their roll call, then what each class
 * is waiting for.
 */
export async function TeacherDashboard({
  profile,
}: {
  profile: SessionProfile;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("dashboard.teacher"),
    getLocale(),
  ]);
  const [staff, classes, lessons] = profile.staffId
    ? await Promise.all([
        prisma.staff.findFirst({
          where: {
            id: profile.staffId,
            establishmentId: profile.establishmentId,
          },
          select: { firstName: true, lastName: true },
        }),
        getTeacherClasses(profile.staffId),
        getTeacherLessons(profile.staffId, locale, { currentYearOnly: true }),
      ])
    : [null, [], []];

  if (!staff) {
    return (
      <div className="flex flex-col gap-8">
        <HomeHeader name={(await getOwnName(profile)).name} action={t("messages")} />
        <PortalEmpty message={t("noStaff")} />
      </div>
    );
  }

  const today = schoolToday();
  const now = schoolTime(new Date());
  const holidays = await getUpcomingHolidays(profile.establishmentId);
  const weekday = holidayOn(holidays, today)
    ? null
    : new Date(today).getUTCDay();
  const taughtToday = new Set(
    lessons.filter((l) => l.dayOfWeek === weekday).map((l) => l.classId)
  );

  return (
    <div className="flex flex-col gap-8">
      <HomeHeader
        name={`${staff.firstName} ${staff.lastName}`}
        detail={t("summary", {
          classes: classes.length,
          students: classes.reduce((sum, c) => sum + c.students, 0),
        })}
        action={t("messages")}
      />
      <CheckInCard profile={profile} />
      <HolidayNotice establishmentId={profile.establishmentId} />
      <EventNotice profile={profile} />
      <StudentAlerts
        classIds={classes
          .filter((c) => c.isMainTeacher)
          .map((c) => c.id)}
      />

      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr] lg:gap-x-6">
        <NextLessons
          lessons={lessons.map((l) => ({
            ...l,
            title: l.className,
            details: [l.subject, l.room],
          }))}
          holidays={holidays}
          href={`/timetable/teacher/${profile.staffId}`}
          action={(lesson) =>
            lesson.startTime <= now && now < lesson.endTime ? (
              <Button asChild size="sm">
                <Link
                  href={classHref({ classId: lesson.classId, date: today, startTime: lesson.startTime })}
                >
                  <LinkPending>
                    <DoorOpen className="size-4" />
                  </LinkPending>
                  {t("enterClass")}
                </Link>
              </Button>
            ) : (
              <RollCallLink lesson={lesson} classes={classes} />
            )
          }
        />
        {/* On phones, the classes come before the announcements. */}
        <div className="order-last lg:order-none">
          <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
            <LatestAnnouncements
              profile={profile}
              href="/announcements"
              take={3}
            />
          </Suspense>
        </div>

        <section className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionTitle
            title={t("classesTitle")}
            href="/classes"
            link={t("classesLink")}
          />
          {classes.length === 0 ? (
            <PortalEmpty message={t("noClasses")} />
          ) : (
            classes.map((klass) => (
              <ClassCard
                key={klass.id}
                klass={klass}
                taughtToday={taughtToday.has(klass.id)}
              />
            ))
          )}
        </section>
      </div>
    </div>
  );
}

/** Where to scan the code of the room, once the school uses it. */
async function CheckInCard({ profile }: { profile: SessionProfile }) {
  const [t, settings, toExplain] = await Promise.all([
    getTranslations("teacherAttendance.dashboard"),
    getSettings(profile.establishmentId),
    prisma.teacherSession.count({
      where: { staffId: profile.staffId!, status: { in: EXPLAINABLE } },
    }),
  ]);
  if (settings.mode === "off" || !follows(settings, profile.staffId!)) return null;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("ready")}</p>
        {toExplain > 0 && (
          <Link
            href="/teacher-attendance/mine"
            className="mt-1 inline-flex min-h-9 items-center text-sm font-bold text-destructive underline"
          >
            {t("toExplain", { count: toExplain })}
          </Link>
        )}
      </div>
      <div className="flex gap-2">
        <Button asChild size="lg" className="flex-1">
          <Link href="/teacher-attendance/check-in">
            <QrCode />
            {t("open")}
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="flex-1">
          <Link href="/teacher-attendance/mine">{t("mine")}</Link>
        </Button>
      </div>
    </section>
  );
}

/** To the roll call of this lesson. */
async function RollCallLink({
  lesson,
  classes,
}: {
  lesson: TeacherLesson;
  classes: TeacherClass[];
}) {
  const t = await getTranslations("dashboard.teacher");
  // Roll calls are open to the teachers assigned to the class.
  const klass = classes.find(
    (c) => c.id === lesson.classId && c.subjects.length > 0
  );
  if (!klass) return null;
  const done =
    klass.lessonCalls.length > 0
      ? klass.lessonCalls.some(
          (c) => c.startTime <= lesson.startTime && lesson.startTime < c.endTime
        )
      : !!klass.rollCall;
  const Icon = done ? CircleCheck : ClipboardCheck;
  return (
    <Button
      asChild
      size="sm"
      variant={done ? "ghost" : "outline"}
    >
      <Link href={`${rollCallHref(klass.id)}?at=${lesson.startTime}`}>
        <LinkPending>
          <Icon className="size-4" />
        </LinkPending>
        {t(done ? "rollCallDone" : "takeRollCall")}
      </Link>
    </Button>
  );
}

async function ClassCard({
  klass,
  taughtToday,
}: {
  klass: TeacherClass;
  taughtToday: boolean;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("dashboard.teacher"),
    getLocale(),
  ]);
  const { rollCall } = klass;

  return (
    <article className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 xl:flex-row xl:items-center xl:gap-6">
      <div className="flex flex-wrap items-center gap-2 xl:w-40 xl:shrink-0 xl:flex-col xl:items-start">
        <h3 className="text-lg font-bold tracking-tight">{klass.name}</h3>
        {klass.isMainTeacher && (
          <Badge variant="secondary">{t("mainTeacher")}</Badge>
        )}
      </div>
      <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
        {klass.subjects.length > 0 && (
          <HomeTile
            href={rollCallHref(klass.id)}
            icon={navIcon("discipline")}
            label={t("rollCall")}
            value={t(rollCall ? "done" : taughtToday ? "toDo" : "noLesson")}
            note={
              rollCall
                ? t("absent", { count: rollCall.absent })
                : t(taughtToday ? "lessonToday" : "openRollCall")
            }
            tone={rollCall ? "good" : taughtToday ? "warning" : "neutral"}
          />
        )}
        {klass.subjects.map(({ id, nameFr, nameEn, current, last }) => {
          const sequence = current ?? last;
          return (
            <HomeTile
              key={id}
              href={
                sequence
                  ? `/grades/${klass.id}/${id}/${sequence.id}`
                  : "/grades"
              }
              icon={navIcon("grades")}
              label={localName({ nameFr, nameEn }, locale)}
              value={current?.name ?? (last ? t("complete") : "—")}
              note={
                current
                  ? t("entered", {
                      done: current.entered,
                      total: klass.students,
                    })
                  : t(last ? "completeNote" : "noSequence")
              }
              tone={
                current
                  ? current.entered > 0
                    ? "warning"
                    : "neutral"
                  : last
                    ? "good"
                    : "neutral"
              }
            />
          );
        })}
        <HomeTile
          href={`/classes/${klass.id}`}
          icon={navIcon("students")}
          label={t("students")}
          value={String(klass.students)}
          note={t("studentsNote")}
          tone="neutral"
        />
        {klass.isMainTeacher && (
          <HomeTile
            href="/grades"
            icon={navIcon("settingsAudit")}
            label={t("reportCards")}
            value={t("reportCardsValue")}
            note={t("reportCardsNote")}
            tone="neutral"
          />
        )}
      </div>
    </article>
  );
}
