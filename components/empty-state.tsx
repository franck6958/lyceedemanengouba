import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Takes the place of a list that has nothing to show, or could not load. */
export function EmptyState({
  icon: Icon,
  tone = "bg-brand-soft text-brand-ink",
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  tone?: string;
  title: string;
  text: string;
  /** What to do about it. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
      <span
        aria-hidden
        className={cn("grid size-14 place-items-center rounded-2xl", tone)}
      >
        <Icon className="size-7" />
      </span>
      <div role="status" className="max-w-sm">
        <p className="font-bold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}
