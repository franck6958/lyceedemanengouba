"use client";

import type { ReactNode } from "react";
import {
  type DateTimeFormatOptions,
  useFormatter,
  useTranslations,
} from "next-intl";
import {
  Languages,
  type LucideIcon,
  Megaphone,
  School,
  UsersRound,
} from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import type { SectionCode, UserRole } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";

const TIME_ZONE = "Africa/Douala";
const ANNOUNCEMENTS_PER_PAGE = 5;

export type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  author: { firstName: string; lastName: string } | null;
  section: { code: SectionCode } | null;
  class: { name: string } | null;
  role: UserRole | null;
};

type Audience = { label: string; icon: LucideIcon; tone: string };

/** Announcements as cards, newest first and grouped by month: the day, who each
 *  one is for, the message and who wrote it. A few at a time. */
export function AnnouncementList({
  announcements,
  highlightLatest = false,
  actions,
}: {
  announcements: AnnouncementItem[];
  /** The first card stands out as the latest announcement. */
  highlightLatest?: boolean;
  actions?: (announcement: AnnouncementItem) => ReactNode;
}) {
  const t = useTranslations("portal");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const format = useFormatter();
  const { rows, pager } = usePaged(announcements, ANNOUNCEMENTS_PER_PAGE);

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
  for (const a of rows) {
    const month = format.dateTime(a.createdAt, {
      month: "long",
      year: "numeric",
      timeZone: TIME_ZONE,
    });
    months.set(month, [...(months.get(month) ?? []), a]);
  }

  const part = (date: Date, options: DateTimeFormatOptions) =>
    format.dateTime(date, { ...options, timeZone: TIME_ZONE });

  const pages = [...months].map(([month, items]) => (
    <section key={month} className="flex flex-col gap-3">
      <h2 className="text-sm font-bold tracking-tight first-letter:uppercase">
        {month}
      </h2>
      {items.map((a) => {
        const audiences = audiencesOf(a);
        const latest = highlightLatest && a.id === announcements[0].id;
        const author = a.author
          ? `${a.author.lastName} ${a.author.firstName}`
          : t("announcements.school");
        return (
          <article
            key={a.id}
            className={cn(
              "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-4 rounded-2xl border bg-card p-5 shadow-sm sm:gap-x-6 sm:p-6",
              latest && "border-primary/40 bg-grad-soft"
            )}
          >
            <time
              dateTime={a.createdAt.toISOString()}
              className={cn(
                "flex w-16 flex-col items-center self-start rounded-2xl py-2.5 text-center sm:row-span-2",
                latest
                  ? "bg-brand-ink text-background"
                  : [audiences[0].tone, "text-foreground!"]
              )}
            >
              <span className="text-xs font-semibold first-letter:uppercase">
                {part(a.createdAt, { weekday: "short" })}
              </span>
              <span className="text-2xl leading-tight font-bold tabular-nums">
                {part(a.createdAt, { day: "numeric" })}
              </span>
              <span className="text-xs font-semibold">
                {part(a.createdAt, { month: "short" })}
              </span>
            </time>

            <header className="flex min-w-0 flex-col justify-center gap-2 sm:justify-start">
              <div className="flex flex-wrap gap-1.5">
                {latest && (
                  <span className="rounded-full bg-brand-ink px-2.5 py-1 text-xs font-semibold text-background">
                    {t("announcements.latest")}
                  </span>
                )}
                {audiences.map(({ label, icon: Icon, tone }) => (
                  <span
                    key={label}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                      latest ? "bg-card" : tone,
                      "text-foreground!"
                    )}
                  >
                    <Icon aria-hidden className="size-3.5" />
                    {label}
                  </span>
                ))}
              </div>
              <h3
                className={cn(
                  "font-bold tracking-tight break-words",
                  latest ? "text-xl sm:text-2xl" : "text-lg"
                )}
              >
                {a.title}
              </h3>
            </header>

            <div className="col-span-2 flex min-w-0 flex-col gap-4 sm:col-span-1 sm:col-start-2">
              <p className="max-w-prose leading-relaxed break-words whitespace-pre-line">
                {a.body}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
                <p className="text-xs text-muted-foreground">
                  <bdi className="font-semibold text-foreground">
                    {author}
                  </bdi>
                  {" · "}
                  {part(a.createdAt, { hour: "2-digit", minute: "2-digit" })}
                  {a.editedAt &&
                    ` · ${t("announcements.edited", {
                      date: part(a.editedAt, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    })}`}
                </p>
                {actions?.(a)}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  ));

  return (
    <>
      {pages}
      {pager.total > ANNOUNCEMENTS_PER_PAGE && <Pager {...pager} />}
    </>
  );
}
