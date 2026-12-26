"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type Tab =
  | "day"
  | "teachers"
  | "week"
  | "progress"
  | "visas"
  | "overdue"
  | "syllabus"
  | "settings";

export function BookTabs({
  tabs,
}: {
  tabs: { key: Tab; count?: number }[];
}) {
  const t = useTranslations("lessonBook.tabs");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="max-w-full self-start overflow-x-auto rounded-xl border bg-card p-1 shadow-sm">
      <ul className="flex min-w-max gap-1">
        {tabs.map(({ key, count }) => {
          const href = key === "day" ? "/lesson-book" : `/lesson-book/${key}`;
          const active = pathname === href;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
                  active
                    ? "bg-brand-soft text-brand-ink"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(key)}
                {!!count && (
                  <span className="rounded-full bg-brand-ink px-2 text-xs text-card tabular-nums">
                    {count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
