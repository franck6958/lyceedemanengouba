import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { findRollCallClass } from "@/lib/attendance";
import { holidayName } from "@/lib/holidays";
import { AttendanceGrid } from "./attendance-grid";

export default async function AttendancePage({
  params,
}: {
  params: Promise<{ classId: string; date: string }>;
}) {
  const { classId, date } = await params;
  const locale = await getLocale();
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );

  const klass = await findRollCallClass(profile, classId);
  if (!klass) notFound();

  const dateObj = new Date(date);
  if (Number.isNaN(dateObj.getTime())) notFound();

  const [t, holiday, enrollments, absences, recordCount] = await Promise.all([
    getTranslations("holidays"),
    prisma.holiday.findFirst({
      where: {
        establishmentId: profile.establishmentId,
        startDate: { lte: dateObj },
        endDate: { gte: dateObj },
      },
      select: { name: true, nameEn: true },
    }),
    prisma.enrollment.findMany({
      where: { classId, status: "active" },
      include: {
        student: {
          include: {
            guardians: {
              include: { guardian: { include: { userLink: true } } },
              orderBy: { isPrimary: "desc" },
            },
          },
        },
      },
      orderBy: { student: { lastName: "asc" } },
    }),
    prisma.absence.findMany({ where: { classId, date: dateObj } }),
    prisma.attendanceRecord.count({ where: { classId, date: dateObj } }),
  ]);

  const absenceByStudent = new Map(absences.map((a) => [a.studentId, a]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{klass.name}</CardTitle>
        <CardDescription>
          {date} · {recordCount > 0 ? "Appel déjà fait" : "Appel non fait"}. À
          l&apos;enregistrement, les parents sont prévenus de la présence ou de
          l&apos;absence de leur enfant.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {holiday && (
          <Alert>
            <CalendarOff className="text-warning" />
            <AlertDescription className="text-foreground">
              {t("rollCallWarning", {
                name: holidayName(holiday, locale),
              })}
            </AlertDescription>
          </Alert>
        )}
        <AttendanceGrid
          classId={classId}
          date={date}
          initialStudents={enrollments.map((e) => {
            const absence = absenceByStudent.get(e.student.id);
            return {
              id: e.student.id,
              name: `${e.student.lastName} ${e.student.firstName}`,
              absent: !!absence,
              justified: absence?.justified ?? false,
              justification: absence?.justification ?? "",
              parents: e.student.guardians.map(({ guardian }) => ({
                id: guardian.id,
                name: `${guardian.lastName} ${guardian.firstName}`,
                hasAccount: !!guardian.userLink,
              })),
            };
          })}
        />
      </CardContent>
    </Card>
  );
}
