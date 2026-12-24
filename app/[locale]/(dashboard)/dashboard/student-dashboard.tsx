import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { getAnnouncements, getPortalStudent } from "@/lib/portal";
import { getClassLessons, nextLessonDay } from "@/lib/timetable";
import { cn } from "@/lib/utils";
import { HomeHeader, SectionTitle, StudentFigures } from "./home-parts";

type PupilClass = { id: string; sectionId: string };

/** Pupils' home: where they stand, their next lessons, the school's news. */
export async function StudentDashboard({
  profile,
}: {
  profile: SessionProfile;
}) {
  const [t, student] = await Promise.all([
    getTranslations("dashboard.home"),
    getPortalStudent(profile),
  ]);
  if (!student) {
    return (
      <div className="flex flex-col gap-8">
        <HomeHeader name={profile.email ?? ""} />
        <PortalEmpty message={t("noStudent")} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <HomeHeader
        name={`${student.firstName} ${student.lastName}`}
        detail={student.class?.name ?? t("notEnrolled")}
      />

      <section className="flex flex-col gap-4">
        <SectionTitle title={t("myTitle")} />
        <StudentFigures student={student} query="" own />
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-6">
        <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
          <NextLessons klass={student.class} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
          <LatestAnnouncements profile={profile} klass={student.class} />
        </Suspense>
      </div>
    </div>
  );
}

async function NextLessons({ klass }: { klass: PupilClass | null }) {
  const [t, format, locale] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getLocale(),
  ]);
  const lessons = klass ? await getClassLessons(klass.id, locale) : [];
  const next = nextLessonDay(lessons, new Date());

  const title = !next
    ? t("lessonsTitle")
    : next.inDays === 0
      ? t("lessonsToday")
      : next.inDays === 1
        ? t("lessonsTomorrow")
        : t("lessonsOn", {
            day: format.dateTime(next.date, {
              weekday: "long",
              timeZone: "UTC",
            }),
          });

  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={title}
        href="/me/timetable"
        link={next ? t("lessonsLink") : null}
      />
      {!next ? (
        <PortalEmpty message={t("lessonsEmpty")} />
      ) : (
        <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {next.lessons.map((lesson) => {
            const details = [lesson.teacher, lesson.room].filter(Boolean);
            return (
              <li
                key={lesson.id}
                className={cn(
                  "flex items-start gap-4 px-4 py-3 sm:px-5",
                  lesson.state === "now" && "bg-brand-soft"
                )}
              >
                <span className="w-24 shrink-0 text-sm tabular-nums text-muted-foreground">
                  {lesson.startTime} – {lesson.endTime}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-sm font-bold",
                      lesson.state === "past" && "text-muted-foreground"
                    )}
                  >
                    {lesson.subject}
                  </span>
                  {details.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {details.join(" · ")}
                    </span>
                  )}
                </span>
                {lesson.state !== "next" && (
                  <span
                    className={cn(
                      "shrink-0 text-xs font-semibold",
                      lesson.state === "now"
                        ? "text-brand-ink"
                        : "text-muted-foreground"
                    )}
                  >
                    {t(lesson.state === "now" ? "lessonNow" : "lessonPast")}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

async function LatestAnnouncements({
  profile,
  klass,
}: {
  profile: SessionProfile;
  klass: PupilClass | null;
}) {
  const [t, format, items] = await Promise.all([
    getTranslations("dashboard.home"),
    getFormatter(),
    getAnnouncements(profile, klass, 4),
  ]);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        title={t("newsTitle")}
        href="/me/announcements"
        link={items.length > 0 ? t("latestLink") : null}
      />
      {items.length === 0 ? (
        <PortalEmpty message={t("newsEmpty")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {items.map((a) => (
            <li key={a.id}>
              <Link
                href="/me/announcements"
                className="block px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <span className="block text-sm font-bold">{a.title}</span>
                <span className="line-clamp-2 text-sm text-muted-foreground">
                  {a.body}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {format.dateTime(a.createdAt, {
                    dateStyle: "medium",
                    timeZone: "Africa/Douala",
                  })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
