"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { MenuHint } from "@/components/menu-hint";

/** The round button on the edge of the side menu, which closes and opens it. */
export function MenuToggle({
  closed,
  controls,
  onToggle,
}: {
  closed: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const t = useTranslations("nav");
  const label = t(closed ? "openMenu" : "closeMenu");
  return (
    <MenuHint label={label} keys="Ctrl B">
      <button
        type="button"
        aria-label={label}
        aria-controls={controls}
        aria-keyshortcuts="Control+B"
        onClick={onToggle}
        className="menu-toggle absolute -end-4 top-[5.15rem] z-10 grid size-8 place-items-center rounded-full border border-sidebar-border bg-card text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
      >
        <span aria-hidden className="menu-toggle-arrow grid place-items-center">
          <ChevronLeft className="size-4" strokeWidth={2.5} />
        </span>
      </button>
    </MenuHint>
  );
}
