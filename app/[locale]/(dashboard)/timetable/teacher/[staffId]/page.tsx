import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getTeacherLessons } from "@/lib/timetable";
import { HolidayNotice, UpcomingHolidays } from "@/components/holidays";
import { TimetableGrid } from "@/components/timetable-grid";
import { TimetableHeader } from "@/components/timetable-header";
import { TimetableOverview } from "@/components/timetable-overview";

export default async function TeacherTimetablePage({
  params,
}: {
  params: Promise<{ staffId: string }>;
}) {
  const { staffId } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);
  const locale = await getLocale();
  const t = await getTranslations("timetable");

  const staff = await prisma.staff.findFirst({
    where: { id: staffId, establishmentId: profile.establishmentId },
    select: { firstName: true, lastName: true, position: true },
  });
  if (!staff) notFound();

  const [lessons, holidays] = await Promise.all([
    getTeacherLessons(staffId, locale, { currentYearOnly: true }),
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
      <TimetableHeader
        icon={UserRound}
        title={`${staff.lastName} ${staff.firstName}`}
        subtitle={staff.position}
      />
      <HolidayNotice establishmentId={profile.establishmentId} />
      <TimetableOverview lessons={lessons} holidays={holidays} showClass />
      <Card>
        <CardContent className="px-4 sm:px-6">
          <TimetableGrid
            lessons={lessons}
            dayLabels={dayLabels}
            emptyLabel={t("empty")}
            holidays={holidays}
            showClass
          />
        </CardContent>
      </Card>
      <UpcomingHolidays establishmentId={profile.establishmentId} />
    </div>
  );
}
