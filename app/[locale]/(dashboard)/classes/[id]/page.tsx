import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, REGISTRAR_ROLES } from "@/lib/auth/session";
import { ClassSubjectsManager } from "./class-subjects-manager";

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole(
    "super_admin",
    "direction",
    "secretariat",
    "enseignant",
    "censeur"
  );
  const t = await getTranslations("classes");
  const tSections = await getTranslations("sections");

  const klass = await prisma.class.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    include: { section: true },
  });

  if (!klass) notFound();

  const [assigned, allSubjects] = await Promise.all([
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
  ]);

  const assignedIds = new Set(assigned.map((a) => a.subjectId));
  const availableSubjects = allSubjects.filter((s) => !assignedIds.has(s.id));

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{klass.name}</CardTitle>
          <CardDescription>
            {klass.level} · {tSections(klass.section.code)} ·{" "}
            {t("capacity")}: {klass.capacity}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <ClassSubjectsManager
            classId={id}
            assigned={assigned}
            availableSubjects={availableSubjects}
            canManage={REGISTRAR_ROLES.includes(profile.role)}
          />
        </CardHeader>
      </Card>
    </div>
  );
}
