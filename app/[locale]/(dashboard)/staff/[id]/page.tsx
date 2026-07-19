import { notFound } from "next/navigation";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { StaffAssignmentsManager } from "./staff-assignments-manager";

export default async function StaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole(...ADMIN_ROLES);

  const member = await prisma.staff.findFirst({
    where: { id, establishmentId: profile.establishmentId },
  });

  if (!member) notFound();

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  const [assignments, classes, subjects] = await Promise.all([
    prisma.staffAssignment.findMany({
      where: { staffId: id },
      include: { class: true, subject: true },
    }),
    currentYear
      ? prisma.class.findMany({
          where: { schoolYearId: currentYear.id },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    prisma.subject.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { nameFr: "asc" },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            {member.lastName} {member.firstName}
          </CardTitle>
          <CardDescription>
            {member.position} · {member.email} · {member.phone}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <StaffAssignmentsManager
            staffId={id}
            assignments={assignments}
            classes={classes}
            subjects={subjects}
          />
        </CardHeader>
      </Card>
    </div>
  );
}
