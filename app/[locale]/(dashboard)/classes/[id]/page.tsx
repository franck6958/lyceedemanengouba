import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FileText, Sheet } from "lucide-react";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { visibleClasses } from "@/lib/student-access";
import { requireRole, COUNCIL_ROLES, ADMIN_ROLES } from "@/lib/auth/session";
import { canPrintClassReportCards } from "@/lib/class-report-cards";
import { StudentAlerts } from "@/components/student-alerts";
import { canHandleAlerts } from "@/lib/student-alerts";
import { ClassReportCards } from "@/components/class-report-cards";
import { ClassSubjectsManager } from "./class-subjects-manager";
import { MainTeacherSelect } from "./main-teacher-select";

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole(
    "super_admin",
    "direction",
    "enseignant",
    "censeur"
  );
  const t = await getTranslations("classes");
  const tSections = await getTranslations("sections");
  const tx = await getTranslations("exports");

  const klass = await prisma.class.findFirst({
    where: { ...visibleClasses(profile), id },
    include: {
      section: true,
      mainTeacher: true,
      _count: { select: { enrollments: { where: IN_CLASS } } },
    },
  });

  if (!klass) notFound();

  const canManage = ADMIN_ROLES.includes(profile.role);

  const [assigned, allSubjects, staff] = await Promise.all([
    prisma.classSubject.findMany({
      where: { classId: id },
      include: { subject: true },
    }),
    prisma.subject.findMany({
      where: {
        establishmentId: profile.establishmentId,
        sectionId: klass.sectionId,
      },
      orderBy: { nameFr: "asc" },
    }),
    canManage
      ? prisma.staff.findMany({
          where: { establishmentId: profile.establishmentId },
          select: { id: true, firstName: true, lastName: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : [],
  ]);

  const assignedIds = new Set(assigned.map((a) => a.subjectId));
  const availableSubjects = allSubjects.filter((s) => !assignedIds.has(s.id));

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>{klass.name}</CardTitle>
              <CardDescription>
                {klass.level} · {tSections(klass.section.code)} ·{" "}
                {t("enrolled")}: {klass._count.enrollments} · {t("capacity")}:{" "}
                {klass.capacity}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <a
                href={`/classes/${id}/roster?format=pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
              >
                <FileText className="size-4" />
                {tx("rosterPdf")}
              </a>
              <a
                href={`/classes/${id}/roster?format=xlsx`}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 py-1.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
              >
                <Sheet className="size-4" />
                {tx("rosterExcel")}
              </a>
            </div>
          </div>
          {canManage ? (
            <MainTeacherSelect
              classId={id}
              mainTeacherId={klass.mainTeacherId}
              staff={staff.map((s) => ({
                id: s.id,
                name: `${s.lastName} ${s.firstName}`,
              }))}
            />
          ) : klass.mainTeacher ? (
            <p className="text-sm text-muted-foreground">
              {t("mainTeacher")} : {klass.mainTeacher.lastName}{" "}
              {klass.mainTeacher.firstName}
            </p>
          ) : null}
        </CardHeader>
      </Card>

      {canHandleAlerts(profile, klass) && <StudentAlerts classIds={[id]} />}

      {canPrintClassReportCards(profile, klass) && (
        <ClassReportCards
          klass={klass}
          canDeliberate={COUNCIL_ROLES.includes(profile.role)}
        />
      )}

      <Card>
        <CardHeader>
          <ClassSubjectsManager
            classId={id}
            assigned={assigned.map((a) => ({
              subjectId: a.subjectId,
              nameFr: a.subject.nameFr,
              // Prisma Decimals cannot be passed to Client Components.
              coefficient: Number(a.coefficient),
            }))}
            availableSubjects={availableSubjects}
            canManage={canManage}
          />
        </CardHeader>
      </Card>
    </div>
  );
}
