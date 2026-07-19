import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { AttendanceGrid } from "./attendance-grid";

export default async function AttendancePage({
  params,
}: {
  params: Promise<{ classId: string; date: string }>;
}) {
  const { classId, date } = await params;
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );

  const klass = await prisma.class.findFirst({
    where: { id: classId, establishmentId: profile.establishmentId },
  });
  if (!klass) notFound();

  const dateObj = new Date(date);
  if (Number.isNaN(dateObj.getTime())) notFound();

  const [enrollments, absences] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, status: "active" },
      include: { student: true },
      orderBy: { student: { lastName: "asc" } },
    }),
    prisma.absence.findMany({ where: { classId, date: dateObj } }),
  ]);

  const absenceByStudent = new Map(absences.map((a) => [a.studentId, a]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{klass.name}</CardTitle>
        <CardDescription>{date}</CardDescription>
      </CardHeader>
      <CardContent>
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
            };
          })}
        />
      </CardContent>
    </Card>
  );
}
