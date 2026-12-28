import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  violet: "from-violet-500 to-fuchsia-500",
  blue: "from-indigo-500 to-blue-500",
  teal: "from-cyan-500 to-teal-600",
  green: "from-emerald-500 to-green-600",
  amber: "from-amber-500 to-orange-600",
  red: "from-rose-500 to-red-600",
  slate: "from-slate-400 to-slate-600",
};
export type TileTone = keyof typeof TONES;

/** First letters of the first two words of a name; signs are left out, as in
 *  "name@school (role)". */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

/** The coloured square that opens the row of a table: initials for a person,
 *  an icon for a thing. Decorative: the name is beside it. */
export function RowTile({
  tone = "violet",
  className,
  children,
}: {
  tone?: TileTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-[0.8rem] font-bold tracking-wide text-white shadow-sm ring-1 ring-inset ring-white/25 [&>svg]:size-[1.15rem]",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** How far along: a thin bar in the colours of the site. */
export function RowBar({
  percent,
  className,
}: {
  percent: number;
  className?: string;
}) {
  return (
    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-muted">
      <span
        className={cn("block h-full rounded-full bg-grad-brand", className)}
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
      />
    </span>
  );
}
