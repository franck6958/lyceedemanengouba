import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, REGISTRAR_ROLES } from "@/lib/auth/session";
import { StudentsManager } from "./students-manager";

export default async function StudentsPage() {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "censeur",
    "secretariat",
    "enseignant"
  );

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  const [studentsRaw, classes] = await Promise.all([
    prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      include: {
        enrollments: {
          where: { schoolYearId: currentYear?.id ?? "" },
          select: { classId: true },
        },
      },
      orderBy: { lastName: "asc" },
    }),
    currentYear
      ? prisma.class.findMany({
          where: { schoolYearId: currentYear.id },
          include: { section: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const students = studentsRaw.map(({ enrollments, ...student }) => ({
    ...student,
    classId: enrollments[0]?.classId ?? null,
  }));

  return (
    <Card>
      <CardContent className="pt-6">
        <StudentsManager
          students={students}
          classes={classes}
          canManage={REGISTRAR_ROLES.includes(profile.role)}
          hasCurrentSchoolYear={!!currentYear}
        />
      </CardContent>
    </Card>
  );
}
