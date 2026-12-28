import { getTranslations } from "next-intl/server";
import { Megaphone } from "lucide-react";
import { AnnouncementList } from "@/components/announcement-list";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getAnnouncements } from "@/lib/portal";

/** A parent sees at once what concerns any of their children, so there is no
 *  child to choose. */
export default async function MyAnnouncementsPage() {
  const profile = await requireRole("eleve", "parent", "intendant");
  const [t, announcements] = await Promise.all([
    getTranslations("portal.announcements"),
    getAnnouncements(profile, 50),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            profile.role === "parent"
              ? "parentSubtitle"
              : profile.role === "intendant"
                ? "officeSubtitle"
                : "subtitle"
          )}
        </p>
      </section>

      {announcements.length === 0 ? (
        <Card className="items-center gap-4 px-6 py-14 text-center text-sm text-muted-foreground">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-2xl chip-lavender"
          >
            <Megaphone className="size-7" />
          </span>
          {t("none")}
        </Card>
      ) : (
        <AnnouncementList announcements={announcements} highlightLatest />
      )}
    </div>
  );
}
