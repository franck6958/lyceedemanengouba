import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES, REGISTRAR_ROLES } from "@/lib/auth/session";
import { getUpcomingHolidays } from "@/lib/holidays";
import { getClassLessons } from "@/lib/timetable";
import { ClassTimetableManager } from "./class-timetable-manager";

export default async function ClassTimetablePage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const profile = await requireRole(...INTERNAL_ROLES);
  const locale = await getLocale();
  const t = await getTranslations("timetable");

  const cls = await prisma.class.findFirst({
    where: { id: classId, establishmentId: profile.establishmentId },
    include: {
      classSubjects: { include: { subject: true } },
      staffAssignments: { include: { staff: true } },
    },
  });
  if (!cls) notFound();

  const lessons = await getClassLessons(classId, locale);

  const subjects = cls.classSubjects.map((cs) => ({
    id: cs.subjectId,
    name: locale === "en" ? cs.subject.nameEn : cs.subject.nameFr,
  }));

  const teacherMap = new Map<string, string>();
  for (const a of cls.staffAssignments) {
    teacherMap.set(a.staffId, `${a.staff.lastName} ${a.staff.firstName}`);
  }
  const teachers = Array.from(teacherMap, ([id, name]) => ({ id, name }));

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/timetable"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>{cls.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClassTimetableManager
            classId={classId}
            lessons={lessons}
            subjects={subjects}
            teachers={teachers}
            holidays={await getUpcomingHolidays(profile.establishmentId)}
            canManage={REGISTRAR_ROLES.includes(profile.role)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
