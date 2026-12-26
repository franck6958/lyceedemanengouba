"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type AttendanceTab = "board" | "excuses" | "report" | "mine" | "settings";
const BASE = "/teacher-attendance";

export function AttendanceTabs({
  tabs,
}: {
  tabs: { key: AttendanceTab; count?: number }[];
}) {
  const t = useTranslations("teacherAttendance.tabs");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b">
        {tabs.map(({ key, count }) => {
          const href = key === "board" ? BASE : `${BASE}/${key}`;
          const active =
            pathname === href ||
            // A teacher's history is reached from the report.
            (key === "report" && pathname.startsWith(`${BASE}/staff/`));
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 border-b-[3px] px-3 font-semibold",
                  active
                    ? "border-primary text-brand-ink"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {t(key)}
                {!!count && (
                  <span className="rounded-md bg-gold px-1.5 text-sm font-bold text-[#2b1d00]">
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
