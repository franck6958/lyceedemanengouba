import { cn } from "@/lib/utils";

/** Decorative: the name is always written nearby. */
export function InitialsAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "chip-lavender grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold",
        className
      )}
    >
      <span className="text-brand-ink">{initials}</span>
    </span>
  );
}
