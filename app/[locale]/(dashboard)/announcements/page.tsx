import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { AnnouncementsManager } from "./announcements-manager";

export default async function AnnouncementsPage() {
  const profile = await requireRole(...INTERNAL_ROLES);

  const [announcements, sections, classes] = await Promise.all([
    prisma.announcement.findMany({
      where: { establishmentId: profile.establishmentId },
      include: { section: true, class: true, author: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.section.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { code: "asc" },
    }),
    prisma.class.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <AnnouncementsManager
      announcements={announcements}
      sections={sections}
      classes={classes}
    />
  );
}
