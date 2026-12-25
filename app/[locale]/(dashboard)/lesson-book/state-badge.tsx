import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  Clock,
  Lock,
  type LucideIcon,
  Pencil,
  TriangleAlert,
  UserX,
} from "lucide-react";
import type { SessionState } from "@/lib/lesson-session";
import { cn } from "@/lib/utils";

export type AgendaState = SessionState | "absent";

const LOOKS: Record<AgendaState, { icon: LucideIcon; tone: string }> = {
  late: { icon: TriangleAlert, tone: "bg-destructive/10 text-destructive" },
  toFill: { icon: Pencil, tone: "bg-warning/10 text-warning" },
  draft: { icon: Pencil, tone: "bg-muted text-muted-foreground" },
  signed: { icon: BadgeCheck, tone: "bg-brand-soft text-brand-ink" },
  visaed: { icon: Lock, tone: "bg-success/10 text-success" },
  upcoming: { icon: Clock, tone: "bg-muted text-muted-foreground" },
  absent: { icon: UserX, tone: "bg-muted text-muted-foreground" },
};
export const STATES = Object.keys(LOOKS) as AgendaState[];

export function StateBadge({ state }: { state: AgendaState }) {
  const t = useTranslations("lessonBook.states");
  const { icon: Icon, tone } = LOOKS[state];
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone,
      )}
    >
      <Icon aria-hidden className="size-3" />
      {t(state)}
    </span>
  );
}
