"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAGE_SIZE, PAGE_SIZES } from "@/lib/page-size";
import { cn } from "@/lib/utils";

/** The rows of one page of a list, and what <Pager> needs to change page. */
export function usePaged<T>(items: T[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  // Deleting the last row of the last page must not leave an empty page.
  const current = Math.min(page, pageCount(items.length, pageSize));
  const start = (current - 1) * pageSize;
  return {
    rows: items.slice(start, start + pageSize),
    /** To call when a search or a filter changes the list. */
    toFirstPage: () => setPage(1),
    pager: { page: current, total: items.length, pageSize, onChange: setPage },
  };
}

const pageCount = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

/** First, last and nearby pages; null marks a gap. Always 7 slots at most. */
function pageSlots(page: number, total: number): (number | null)[] {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (total <= 7) return range(1, total);
  if (page <= 4) return [...range(1, 5), null, total];
  if (page >= total - 3) return [1, null, ...range(total - 4, total)];
  return [1, null, page - 1, page, page + 1, null, total];
}

/** Large enough for a finger on a phone. */
const ARROW = "size-10 text-brand-ink hover:bg-card hover:text-brand-ink lg:size-8";

/** Under a long list: which rows are shown, and the way to the others. */
export function Pager({
  page,
  total,
  pageSize = PAGE_SIZE,
  label,
  onChange,
  onPageSizeChange,
}: {
  page: number;
  /** Rows on all the pages together. */
  total: number;
  pageSize?: number;
  /** Tells apart the pages of two lists on the same screen. */
  label?: string;
  onChange: (page: number) => void;
  /** When given, the reader chooses how many rows a page has. */
  onPageSizeChange?: (pageSize: number) => void;
}) {
  const tCommon = useTranslations("common");
  const totalPages = pageCount(total, pageSize);
  const start = (page - 1) * pageSize;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {total > 0
            ? tCommon("range", {
                from: start + 1,
                to: Math.min(start + pageSize, total),
                total,
              })
            : tCommon("results", { count: 0 })}
        </p>
        {onPageSizeChange && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden>{tCommon("perPage")}</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => onPageSizeChange(Number(value))}
            >
              <SelectTrigger
                aria-label={tCommon("perPage")}
                className="tabular-nums data-[size=default]:h-9"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {totalPages > 1 && (
        <nav
          aria-label={label ?? tCommon("pages")}
          className="ms-auto flex items-center gap-0.5 rounded-full border border-primary/50 bg-grad-soft p-1 shadow-sm"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={tCommon("previous")}
            title={tCommon("previous")}
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
            className={ARROW}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="px-2 text-sm font-medium tabular-nums lg:hidden">
            {page} / {totalPages}
          </span>
          <ul className="flex items-center gap-0.5 max-lg:hidden">
            {pageSlots(page, totalPages).map((slot, i) => (
              <li key={i} className="grid min-w-8 place-items-center">
                {slot === null ? (
                  <span aria-hidden className="text-muted-foreground">
                    …
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={tCommon("pageOf", {
                      page: slot,
                      total: totalPages,
                    })}
                    aria-current={slot === page ? "page" : undefined}
                    onClick={() => onChange(slot)}
                    className={cn(
                      "h-8 min-w-8 px-2 font-medium tabular-nums hover:bg-card",
                      slot === page &&
                        "bg-grad-nav font-bold text-white shadow-sm hover:text-white dark:text-[#140f22] dark:hover:text-[#140f22]"
                    )}
                  >
                    {slot}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={tCommon("next")}
            title={tCommon("next")}
            disabled={page >= totalPages}
            onClick={() => onChange(page + 1)}
            className={ARROW}
          >
            <ChevronRight className="size-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}

/** Search box above a list. */
export function SearchField({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative flex-1 md:max-w-sm", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 ps-10"
      />
    </div>
  );
}
