import { Pencil, UserCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import type { StaffValues } from "@/lib/validation/staff";
import { StaffDialog } from "../staff-dialog";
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

  const [t, tNav, assignments, classes, subjects] = await Promise.all([
    getTranslations("staff"),
    getTranslations("nav"),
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
            {[member.civility, member.lastName, member.firstName]
              .filter(Boolean)
              .join(" ")}
          </CardTitle>
          <CardDescription>
            {[member.position, member.email, member.phone]
              .filter(Boolean)
              .join(" · ")}
          </CardDescription>
          <div className="mt-2 flex flex-wrap gap-2">
            <StaffDialog
              trigger={
                <Button variant="outline">
                  <Pencil />
                  {t("edit")}
                </Button>
              }
              member={{
                id,
                values: {
                  first_name: member.firstName,
                  last_name: member.lastName,
                  position: member.position ?? "",
                  phone: member.phone ?? "",
                  email: member.email ?? "",
                  civility: (member.civility ?? "") as StaffValues["civility"],
                },
              }}
            />
            <Button asChild variant="outline">
              <Link href={`/teacher-attendance/staff/${id}`}>
                <UserCheck />
                {tNav("teacherAttendance")}
              </Link>
            </Button>
          </div>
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
