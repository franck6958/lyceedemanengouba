import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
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

  const canManage = REGISTRAR_ROLES.includes(profile.role);
  const t = await getTranslations("exports");

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div className="flex justify-end">
          {/* Download endpoint (route handler), not a page — a plain anchor is correct. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/students/export"
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
          >
            <Download className="size-4" />
            {t("excel")}
          </a>
        </div>
      )}
      <Card>
        <CardContent className="pt-6">
          <StudentsManager
            students={students}
            classes={classes}
            canManage={canManage}
            hasCurrentSchoolYear={!!currentYear}
          />
        </CardContent>
      </Card>
    </div>
  );
}
