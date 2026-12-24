import { getFormatter, getTranslations } from "next-intl/server";
import {
  Languages,
  type LucideIcon,
  Megaphone,
  School,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { getAnnouncements, resolvePortalContext } from "@/lib/portal";
import { cn } from "@/lib/utils";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";

const TIME_ZONE = "Africa/Douala";

export default async function MyAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, tRoles, tSections, format] = await Promise.all([
    getTranslations("portal"),
    getTranslations("roles"),
    getTranslations("sections"),
    getFormatter(),
  ]);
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

  type Announcement = (typeof announcements)[number];

  /** Who the announcement is for. */
  const audienceOf = (
    a: Announcement
  ): { label: string; icon: LucideIcon; tone: string } => {
    if (a.class) {
      return { label: a.class.name, icon: School, tone: "chip-aqua" };
    }
    if (a.section) {
      return {
        label: tSections(a.section.code),
        icon: Languages,
        tone: "chip-periwinkle",
      };
    }
    if (a.role) {
      return { label: tRoles(a.role), icon: UsersRound, tone: "chip-mint" };
    }
    return {
      label: t("announcements.all"),
      icon: Megaphone,
      tone: "chip-lavender",
    };
  };

  const months = new Map<string, Announcement[]>();
  for (const a of announcements) {
    const month = format.dateTime(a.createdAt, {
      month: "long",
      year: "numeric",
      timeZone: TIME_ZONE,
    });
    months.set(month, [...(months.get(month) ?? []), a]);
  }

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

      {[...months].map(([month, items]) => (
        <section key={month} className="flex flex-col gap-3">
          <h2 className="text-sm font-bold tracking-tight first-letter:uppercase">
            {month}
          </h2>
          {items.map((a) => {
            const { label, icon: Icon, tone } = audienceOf(a);
            return (
              <article
                key={a.id}
                className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:p-6"
              >
                <header className="flex items-start gap-4">
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-11 shrink-0 place-items-center rounded-2xl",
                      tone
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold tracking-tight break-words sm:text-lg">
                        {a.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <time
                          dateTime={a.createdAt.toISOString()}
                          className="inline-block first-letter:uppercase"
                        >
                          {format.dateTime(a.createdAt, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            timeZone: TIME_ZONE,
                          })}
                        </time>
                        {a.author &&
                          ` · ${a.author.lastName} ${a.author.firstName}`}
                      </p>
                    </div>
                    <Badge className="px-3 py-1">{label}</Badge>
                  </div>
                </header>
                <p className="text-sm leading-relaxed break-words whitespace-pre-line sm:text-[0.95rem]">
                  {a.body}
                </p>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
