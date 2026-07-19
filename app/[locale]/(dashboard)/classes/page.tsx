import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { prisma } from "@/lib/prisma";
import { requireRole, REGISTRAR_ROLES } from "@/lib/auth/session";
import { ClassesManager } from "./classes-manager";
import { SubjectsManager } from "./subjects-manager";

export default async function ClassesPage() {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "secretariat",
    "enseignant",
    "censeur"
  );

  const [sections, subjects, currentYear] = await Promise.all([
    prisma.section.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { code: "asc" },
    }),
    prisma.subject.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { nameFr: "asc" },
    }),
    prisma.schoolYear.findFirst({
      where: { establishmentId: profile.establishmentId, isCurrent: true },
    }),
  ]);

  const classes = currentYear
    ? await prisma.class.findMany({
        where: { schoolYearId: currentYear.id },
        orderBy: { name: "asc" },
      })
    : [];

  const canManage = REGISTRAR_ROLES.includes(profile.role);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-6 pt-6">
          <ClassesManager
            classes={classes}
            sections={sections}
            canManage={canManage}
            hasCurrentSchoolYear={!!currentYear}
          />
          <Separator />
          <SubjectsManager
            subjects={subjects}
            sections={sections}
            canManage={canManage}
          />
        </CardContent>
      </Card>
    </div>
  );
}
