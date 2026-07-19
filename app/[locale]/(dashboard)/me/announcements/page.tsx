import { getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { formatDate } from "@/lib/format";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";

export default async function MyAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const t = await getTranslations("portal");
  const tRoles = await getTranslations("roles");
  const tSections = await getTranslations("sections");
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: active.id },
    orderBy: { enrolledAt: "desc" },
    include: { class: { select: { id: true, sectionId: true } } },
  });

  // A student/parent sees: establishment-wide announcements, ones targeting
  // their section or class, and ones targeting their own role.
  const announcements = await prisma.announcement.findMany({
    where: {
      establishmentId: profile.establishmentId,
      OR: [
        { sectionId: null, classId: null, role: null },
        { role: profile.role },
        ...(enrollment
          ? [
              { sectionId: enrollment.class.sectionId },
              { classId: enrollment.classId },
            ]
          : []),
      ],
    },
    include: { author: true, section: true, class: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const audience = (a: (typeof announcements)[number]): string => {
    if (a.class) return a.class.name;
    if (a.section) return tSections(a.section.code);
    if (a.role) return tRoles(a.role);
    return t("announcements.all");
  };

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader
        title={t("announcements.title")}
        students={students}
        active={active}
      />

      {announcements.length === 0 ? (
        <PortalEmpty message={t("announcements.none")} />
      ) : (
        <div className="flex flex-col gap-4">
          {announcements.map((a) => (
            <Card key={a.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-base">{a.title}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDate(a.createdAt)}
                    {a.author
                      ? ` · ${a.author.lastName} ${a.author.firstName}`
                      : ""}
                  </p>
                </div>
                <Badge variant="secondary">{audience(a)}</Badge>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm text-foreground/90">
                  {a.body}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
