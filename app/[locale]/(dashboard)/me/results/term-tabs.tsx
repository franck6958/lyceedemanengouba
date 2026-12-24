"use client";

import { type ReactNode, useState } from "react";
import { cn } from "@/lib/utils";

/** One term at a time: its name and average to choose from, then its results. */
export function TermTabs({
  label,
  terms,
  initial,
}: {
  label: string;
  terms: { id: string; name: string; average: string; content: ReactNode }[];
  initial: string;
}) {
  const [picked, setPicked] = useState(initial);
  const selected = terms.find((term) => term.id === picked) ?? terms[0];

  return (
    <div className="flex flex-col gap-4">
      {terms.length > 1 && (
        <div
          role="group"
          aria-label={label}
          className="grid gap-1 rounded-2xl border bg-card p-1.5 shadow-sm"
          style={{
            gridTemplateColumns: `repeat(${terms.length}, minmax(0, 1fr))`,
          }}
        >
          {terms.map(({ id, name, average }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === selected.id}
              onClick={() => setPicked(id)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-center transition-colors",
                id === selected.id
                  ? "bg-brand-soft text-brand-ink"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span className="text-xs font-medium wrap-break-word sm:text-sm">
                {name}
              </span>
              <span className="text-sm font-bold tabular-nums sm:text-base">
                {average}
              </span>
            </button>
          ))}
        </div>
      )}
      {selected.content}
    </div>
  );
}
