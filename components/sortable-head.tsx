"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** null: the list keeps its own order. */
export type SortState<Column extends string> = {
  column: Column;
  descending: boolean;
} | null;

/** A column title that sorts: up, then down, then back to the list's order. */
export function SortableHead<Column extends string>({
  column,
  sort,
  onSort,
  className,
  children,
}: {
  column: Column;
  sort: SortState<Column>;
  onSort: (sort: SortState<Column>) => void;
  className?: string;
  children: ReactNode;
}) {
  const active = sort?.column === column ? sort : null;
  const Icon = !active ? ChevronsUpDown : active.descending ? ArrowDown : ArrowUp;
  return (
    <TableHead
      aria-sort={
        !active ? "none" : active.descending ? "descending" : "ascending"
      }
      className={className}
    >
      <button
        type="button"
        onClick={() =>
          onSort(
            !active
              ? { column, descending: false }
              : active.descending
                ? null
                : { column, descending: true }
          )
        }
        className="-mx-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 outline-none transition-colors hover:bg-brand-ink/10 focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        {children}
        <Icon aria-hidden className={cn("size-3.5", !active && "opacity-60")} />
      </button>
    </TableHead>
  );
}
