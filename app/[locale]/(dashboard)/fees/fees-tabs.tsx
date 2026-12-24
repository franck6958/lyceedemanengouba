"use client";

import { type ReactNode, useState } from "react";
import { useTranslations } from "next-intl";
import { ReceiptText, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

/** What students owe, and the fees that apply to them. */
export function FeesTabs({
  students,
  schedules,
}: {
  students: ReactNode;
  schedules: ReactNode;
}) {
  const t = useTranslations("fees");
  const [view, setView] = useState<"students" | "schedules">("students");
  const tabs = [
    { id: "students", icon: UsersRound, label: t("students") },
    { id: "schedules", icon: ReceiptText, label: t("schedules") },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 shadow-sm sm:self-start">
        {tabs.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
              view === id
                ? "bg-brand-soft text-brand-ink"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>
      {/* Hidden rather than removed: the search and the page are kept. */}
      <div hidden={view !== "students"}>{students}</div>
      <div hidden={view !== "schedules"}>{schedules}</div>
    </div>
  );
}
