import type { LucideIcon } from "lucide-react";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";

/** KPI card: pastel icon chip, label and value. */
export function StatTile({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone: number;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
      <span
        className={cn("grid size-11 place-items-center rounded-2xl", chipTone(tone))}
      >
        <Icon className="size-5" />
      </span>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-2xl font-bold tracking-tight">{value}</p>
      </div>
    </div>
  );
}
