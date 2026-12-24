import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { SessionProfile } from "@/lib/auth/session";
import { getPortalStudent } from "@/lib/portal";
import { getClassLessons } from "@/lib/timetable";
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
          <MyLessons klass={student.class} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-56 rounded-2xl" />}>
          <LatestAnnouncements
            profile={profile}
            klass={student.class}
            href="/me/announcements"
          />
        </Suspense>
      </div>
    </div>
  );
}

async function MyLessons({ klass }: { klass: PupilClass | null }) {
  const locale = await getLocale();
  const lessons = klass ? await getClassLessons(klass.id, locale) : [];
  return (
    <NextLessons
      lessons={lessons.map((l) => ({
        ...l,
        title: l.subject,
        details: [l.teacher, l.room],
      }))}
      href="/me/timetable"
    />
  );
}
