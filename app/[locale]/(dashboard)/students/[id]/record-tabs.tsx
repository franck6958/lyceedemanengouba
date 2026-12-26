"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ChevronRight,
  FileText,
  ShieldCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "profile", icon: UserRound },
  { id: "report", icon: FileText },
  { id: "life", icon: ShieldCheck },
  { id: "fees", icon: Wallet },
] as const;
export type RecordTab = (typeof TABS)[number]["id"];

/** The open tab is in the address, so that other pages can link to it. */
function showTab(id: RecordTab) {
  const url = new URL(window.location.href);
  if (id === "profile") url.searchParams.delete("tab");
  else url.searchParams.set("tab", id);
  window.history.replaceState(null, "", url);
}

/** The parts of a student's record, one at a time. */
export function RecordTabs({
  panels,
}: {
  /** A part left out has no tab: this user may not see it. */
  panels: Partial<Record<RecordTab, ReactNode>>;
}) {
  const t = useTranslations("studentRecord");
  const asked = useSearchParams().get("tab");
  const tabs = TABS.filter(({ id }) => panels[id]);
  const open = tabs.find(({ id }) => id === asked)?.id ?? "profile";

  return (
    <div className="flex flex-col gap-6">
      <div
        className={cn(
          "grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 shadow-sm sm:flex sm:self-start",
          tabs.length === 3 && "max-sm:grid-cols-3"
        )}
      >
        {tabs.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={open === id}
            onClick={() => showTab(id)}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold transition-colors sm:px-4",
              open === id
                ? "bg-brand-soft text-brand-ink"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-4 shrink-0",
                tabs.length === 3 && "max-sm:hidden"
              )}
            />
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>
      {/* Hidden rather than removed: what is being typed is kept. */}
      {tabs.map(({ id }) => (
        <div key={id} hidden={open !== id}>
          {panels[id]}
        </div>
      ))}
    </div>
  );
}

/** A key figure of the record; opens the tab it comes from. */
export function RecordTile({
  tab,
  label,
  value,
  hint,
  alert,
}: {
  tab: RecordTab;
  label: string;
  value: string;
  hint?: string;
  alert?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => showTab(tab)}
      className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-5 text-start shadow-sm transition-colors hover:bg-brand-soft"
    >
      <span className="min-w-0 self-start">
        <span className="block text-sm text-muted-foreground">{label}</span>
        <span className="mt-0.5 block text-xl font-bold tracking-tight tabular-nums">
          {value}
        </span>
        {hint && (
          <span
            className={cn(
              "mt-0.5 block text-sm",
              alert ? "font-medium text-destructive" : "text-muted-foreground"
            )}
          >
            {hint}
          </span>
        )}
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </button>
  );
}
