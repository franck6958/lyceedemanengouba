import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { HolidayNotice } from "@/components/holidays";
import { HomeworkNotice } from "@/components/homework-notice";
import { EventNotice } from "@/components/school-events";
import { PortalEmpty } from "@/components/portal-empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { SessionProfile } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getPortalStudent } from "@/lib/portal";
import { getClassLessons } from "@/lib/timetable";
import { getOwnName } from "@/lib/user-name";
import {
  HomeHeader,
  LatestAnnouncements,
  NextLessons,
  SectionTitle,
  StudentFigures,
} from "./home-parts";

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
        <HomeHeader name={(await getOwnName(profile)).name} />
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
      <HolidayNotice establishmentId={profile.establishmentId} />
      <EventNotice profile={profile} />
      <HomeworkNotice profile={profile} />

      <section className="flex flex-col gap-4">
        <SectionTitle title={t("myTitle")} />
        <StudentFigures student={student} query="" own />
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-6">
        <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
          <MyLessons
            klass={student.class}
            establishmentId={profile.establishmentId}
          />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
          <LatestAnnouncements
            profile={profile}
            href="/me/announcements"
          />
        </Suspense>
      </div>
    </div>
  );
}

async function MyLessons({
  klass,
  establishmentId,
}: {
  klass: PupilClass | null;
  establishmentId: string;
}) {
  const locale = await getLocale();
  const [lessons, holidays] = await Promise.all([
    klass ? getClassLessons(klass.id, locale) : [],
    getUpcomingHolidays(establishmentId),
  ]);
  return (
    <NextLessons
      lessons={lessons.map((l) => ({
        ...l,
        title: l.subject,
        details: [l.teacher, l.room],
      }))}
      holidays={holidays}
      href="/me/timetable"
    />
  );
}
