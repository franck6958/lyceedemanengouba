"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** One child at a time on phones. Every panel is already loaded. */
export function ChildTabs({
  label,
  items,
}: {
  label: string;
  items: { id: string; name: string; panel: React.ReactNode }[];
}) {
  const [picked, setPicked] = useState(items[0]?.id);
  // The picked child may leave the list when the page refreshes.
  const active = items.find((c) => c.id === picked) ?? items[0];

  return (
    <div className="flex flex-col gap-4 md:hidden">
      {items.length > 1 && (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
          {items.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === active.id}
              onClick={() => setPicked(id)}
              className={cn(
                "min-h-12 rounded-xl border-[1.5px] px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                id === active.id
                  ? "border-brand-ink bg-brand-soft"
                  : "border-input bg-card"
              )}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {items.map(({ id, panel }) => (
        <div key={id} hidden={id !== active.id}>
          {panel}
        </div>
      ))}
    </div>
  );
}
