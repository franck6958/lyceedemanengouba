import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { School } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES, ADMIN_ROLES } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getClassLessons } from "@/lib/timetable";
import { HolidayNotice, UpcomingHolidays } from "@/components/holidays";
import { TimetableHeader } from "@/components/timetable-header";
import { TimetableOverview } from "@/components/timetable-overview";
import { ClassTimetableManager } from "./class-timetable-manager";
import { localName } from "@/lib/names";

export default async function ClassTimetablePage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);
  const locale = await getLocale();
  const tSections = await getTranslations("sections");

  const cls = await prisma.class.findFirst({
    where: { id: classId, establishmentId: profile.establishmentId },
    include: {
      section: { select: { code: true } },
      classSubjects: { include: { subject: true } },
    },
  });
  if (!cls) notFound();

  const canManage = ADMIN_ROLES.includes(profile.role);
  const [lessons, holidays, rooms, staff] = await Promise.all([
    getClassLessons(classId, locale),
    getUpcomingHolidays(profile.establishmentId),
    prisma.room.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    // Everyone, not only the teachers of this class: a class with nobody yet
    // could not get any otherwise.
    canManage
      ? prisma.staff.findMany({
          where: { establishmentId: profile.establishmentId },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            assignments: { select: { classId: true, subjectId: true } },
          },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : [],
  ]);

  const subjects = cls.classSubjects.map((cs) => ({
    id: cs.subjectId,
    name: localName(cs.subject, locale),
  }));

  const teachers = staff.map((s) => ({
    id: s.id,
    name: `${s.lastName} ${s.firstName}`,
    position: s.position,
    // What they teach in this class, then in the whole school.
    here: s.assignments
      .filter((a) => a.classId === classId)
      .map((a) => a.subjectId),
    subjects: [...new Set(s.assignments.map((a) => a.subjectId))],
  }));

  return (
    <div className="flex flex-col gap-6">
      <TimetableHeader
        icon={School}
        title={cls.name}
        subtitle={tSections(cls.section.code)}
      />
      <HolidayNotice establishmentId={profile.establishmentId} />
      <TimetableOverview lessons={lessons} holidays={holidays} />
      <Card>
        <CardContent className="px-4 sm:px-6">
          <ClassTimetableManager
            classId={classId}
            lessons={lessons}
            subjects={subjects}
            teachers={teachers}
            rooms={rooms.map((r) => r.name)}
            holidays={holidays}
            canManage={canManage}
          />
        </CardContent>
      </Card>
      <UpcomingHolidays establishmentId={profile.establishmentId} />
    </div>
  );
}
