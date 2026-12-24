import { useFormatter, useTranslations } from "next-intl";
import {
  Languages,
  type LucideIcon,
  Megaphone,
  School,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SectionCode, UserRole } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";

const TIME_ZONE = "Africa/Douala";

export type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  createdAt: Date;
  author: { firstName: string; lastName: string } | null;
  section: { code: SectionCode } | null;
  class: { name: string } | null;
  role: UserRole | null;
};

type Audience = { label: string; icon: LucideIcon; tone: string };

/** Announcements as cards, grouped by month, with who each one is for. */
export function AnnouncementList({
  announcements,
}: {
  announcements: AnnouncementItem[];
}) {
  const t = useTranslations("portal");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const format = useFormatter();

  /** Several when an older announcement combined a class, a section or a role. */
  const audiencesOf = (a: AnnouncementItem): Audience[] => {
    const audiences: Audience[] = [];
    if (a.class) {
      audiences.push({ label: a.class.name, icon: School, tone: "chip-aqua" });
    }
    if (a.section) {
      audiences.push({
        label: tSections(a.section.code),
        icon: Languages,
        tone: "chip-periwinkle",
      });
    }
    if (a.role) {
      audiences.push({
        label: tRoles(a.role),
        icon: UsersRound,
        tone: "chip-mint",
      });
    }
    return audiences.length > 0
      ? audiences
      : [
          {
            label: t("announcements.all"),
            icon: Megaphone,
            tone: "chip-lavender",
          },
        ];
  };

  const months = new Map<string, AnnouncementItem[]>();
  for (const a of announcements) {
    const month = format.dateTime(a.createdAt, {
      month: "long",
      year: "numeric",
      timeZone: TIME_ZONE,
    });
    months.set(month, [...(months.get(month) ?? []), a]);
  }

  return [...months].map(([month, items]) => (
    <section key={month} className="flex flex-col gap-3">
      <h2 className="text-sm font-bold tracking-tight first-letter:uppercase">
        {month}
      </h2>
      {items.map((a) => {
        const audiences = audiencesOf(a);
        const { icon: Icon, tone } = audiences[0];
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
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {audiences.map(({ label }) => (
                    <Badge key={label} className="px-3 py-1">
                      {label}
                    </Badge>
                  ))}
                </div>
              </div>
            </header>
            <p className="text-sm leading-relaxed break-words whitespace-pre-line sm:text-[0.95rem]">
              {a.body}
            </p>
          </article>
        );
      })}
    </section>
  ));
}
