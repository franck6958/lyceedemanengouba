import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { manageableAnnouncements } from "@/lib/announcements";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { AnnouncementBrowser } from "./announcement-browser";
import { NewAnnouncementDialog } from "./new-announcement-dialog";

/** Older announcements stay in the database but are not listed. */
const MAX_LISTED = 50;

export default async function AnnouncementsPage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const establishmentId = profile.establishmentId;

  const [t, announcements, total, sections, classes] = await Promise.all([
    getTranslations("announcements"),
    prisma.announcement.findMany({
      where: { establishmentId },
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
        editedAt: true,
        authorId: true,
        role: true,
        author: { select: { firstName: true, lastName: true } },
        section: { select: { code: true } },
        class: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: MAX_LISTED,
    }),
    prisma.announcement.count({ where: { establishmentId } }),
    prisma.section.findMany({
      where: { establishmentId },
      select: { id: true, code: true },
      orderBy: { code: "asc" },
    }),
    prisma.class.findMany({
      where: { establishmentId, schoolYear: { isCurrent: true } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const manageable = await manageableAnnouncements(profile, announcements);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("count", { count: total })}
            {total > MAX_LISTED && ` · ${t("latest", { count: MAX_LISTED })}`}
          </p>
        </div>
        <NewAnnouncementDialog sections={sections} classes={classes} />
      </section>
      <AnnouncementBrowser
        announcements={announcements}
        manageable={[...manageable]}
      />
    </div>
  );
}
