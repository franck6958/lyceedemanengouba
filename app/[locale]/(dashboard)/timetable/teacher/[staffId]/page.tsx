import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getTeacherLessons } from "@/lib/timetable";
import { HolidayNotice, UpcomingHolidays } from "@/components/holidays";
import { TimetableGrid } from "@/components/timetable-grid";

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
    select: { firstName: true, lastName: true },
  });
  if (!staff) notFound();

  const lessons = await getTeacherLessons(staffId, locale);
  const dayLabels = [
    t("days.mon"),
    t("days.tue"),
    t("days.wed"),
    t("days.thu"),
    t("days.fri"),
    t("days.sat"),
  ];

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/timetable"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>
      <HolidayNotice establishmentId={profile.establishmentId} />
      <Card>
        <CardHeader>
          <CardTitle>
            {staff.lastName} {staff.firstName}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TimetableGrid
            lessons={lessons}
            dayLabels={dayLabels}
            emptyLabel={t("empty")}
            holidays={await getUpcomingHolidays(profile.establishmentId)}
            showClass
          />
        </CardContent>
      </Card>
      <UpcomingHolidays establishmentId={profile.establishmentId} />
    </div>
  );
}
