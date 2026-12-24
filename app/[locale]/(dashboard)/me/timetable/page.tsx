import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getClassLessons } from "@/lib/timetable";
import { HolidayNotice, UpcomingHolidays } from "@/components/holidays";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";
import { TimetableGrid } from "@/components/timetable-grid";
import { TimetableOverview } from "@/components/timetable-overview";

export default async function MyTimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations("timetable");
  const tPortal = await getTranslations("portal");
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={tPortal("noChildren")} />;

  const header = (
    <PortalHeader title={t("one")} students={students} active={active} />
  );

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: active.id },
    orderBy: { enrolledAt: "desc" },
    select: { classId: true },
  });

  if (!enrollment) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <PortalEmpty message={tPortal("noEnrollment")} />
      </div>
    );
  }

  const [lessons, holidays] = await Promise.all([
    getClassLessons(enrollment.classId, locale),
    getUpcomingHolidays(profile.establishmentId),
  ]);
  const dayLabels = [
    t("days.mon"),
    t("days.tue"),
    t("days.wed"),
    t("days.thu"),
    t("days.fri"),
    t("days.sat"),
  ];

  return (
    <div className="flex flex-col gap-6">
      {header}
      <HolidayNotice establishmentId={profile.establishmentId} />
      <TimetableOverview lessons={lessons} holidays={holidays} />
      <Card>
        <CardContent className="px-4 sm:px-6">
          <TimetableGrid
            lessons={lessons}
            dayLabels={dayLabels}
            emptyLabel={t("empty")}
            holidays={holidays}
          />
        </CardContent>
      </Card>
      <UpcomingHolidays establishmentId={profile.establishmentId} />
    </div>
  );
}
