import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { getAnnouncements, resolvePortalContext } from "@/lib/portal";
import { AnnouncementList } from "@/components/announcement-list";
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
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId: active.id },
    orderBy: { enrolledAt: "desc" },
    include: { class: { select: { id: true, sectionId: true } } },
  });

  const announcements = await getAnnouncements(
    profile,
    enrollment?.class ?? null,
    50
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PortalHeader
        title={t("announcements.title")}
        students={students}
        active={active}
      />

      {announcements.length === 0 && (
        <PortalEmpty message={t("announcements.none")} />
      )}

      <AnnouncementList announcements={announcements} />
    </div>
  );
}
