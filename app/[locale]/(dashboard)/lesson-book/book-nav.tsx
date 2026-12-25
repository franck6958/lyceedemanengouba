"use client";

import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ALL = "all";

/** The views of the page, as links so that each keeps its address. */
export function BookTabs({
  tabs,
}: {
  tabs: { href: string; label: string; active: boolean; count?: number }[];
}) {
  const t = useTranslations("lessonBook");
  return (
    <nav
      aria-label={t("views")}
      className="flex max-w-full gap-1 self-start overflow-x-auto rounded-xl border bg-card p-1 shadow-sm"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors",
            tab.active
              ? "bg-brand-soft text-brand-ink"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          {tab.label}
          {!!tab.count && (
            <span className="rounded-full bg-brand-ink px-2 text-xs text-card tabular-nums">
              {tab.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Back and forth by a day or a week. */
export function PeriodNav({
  label,
  previous,
  next,
  previousLabel,
  nextLabel,
}: {
  label: string;
  previous: string;
  next: string;
  previousLabel: string;
  nextLabel: string;
}) {
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-sm">
      <Button asChild size="icon" variant="ghost">
        <Link href={previous} aria-label={previousLabel}>
          <ChevronLeft />
        </Link>
      </Button>
      <p className="min-w-40 flex-1 text-center text-sm font-semibold first-letter:uppercase">
        {label}
      </p>
      <Button asChild size="icon" variant="ghost">
        <Link href={next} aria-label={nextLabel}>
          <ChevronRight />
        </Link>
      </Button>
    </div>
  );
}

/** Narrows a page to one value of an address parameter. */
export function FilterSelect({
  path,
  params,
  name,
  label,
  all,
  options,
}: {
  path: string;
  /** Parameters now in the address, kept when this one changes. */
  params: Record<string, string>;
  name: string;
  label: string;
  all: string;
  options: { id: string; name: string }[];
}) {
  const router = useRouter();
  return (
    <Select
      value={params[name] ?? ALL}
      onValueChange={(value) => {
        const query = new URLSearchParams(params);
        if (value === ALL) query.delete(name);
        else query.set(name, value);
        router.push(`${path}?${query}`);
      }}
    >
      <SelectTrigger aria-label={label} className="w-full min-w-0 sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
