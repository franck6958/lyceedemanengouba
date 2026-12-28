"use client";

import { useLocale } from "next-intl";
import { Tooltip } from "radix-ui";
import { isRtl } from "@/i18n/routing";

/** The name of a button of the side menu, shown beside it. */
export function MenuHint({
  label,
  keys,
  off = false,
  children,
}: {
  label: string;
  keys?: string;
  /** Its words already show. The tree stays the same, for the animation. */
  off?: boolean;
  children: React.ReactNode;
}) {
  const locale = useLocale();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      {!off && (
        <Tooltip.Portal>
          <Tooltip.Content
            side={isRtl(locale) ? "left" : "right"}
            sideOffset={12}
            className="menu-hint z-50 flex items-center gap-2.5 rounded-xl bg-[#1e1b4b] px-3 py-2 text-sm font-semibold text-white shadow-lg dark:bg-[#ece8ff] dark:text-[#1e1b4b]"
          >
            {label}
            {keys && (
              <kbd
                dir="ltr"
                className="rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[0.68rem] font-bold dark:bg-black/10"
              >
                {keys}
              </kbd>
            )}
            <Tooltip.Arrow className="fill-[#1e1b4b] dark:fill-[#ece8ff]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      )}
    </Tooltip.Root>
  );
}
