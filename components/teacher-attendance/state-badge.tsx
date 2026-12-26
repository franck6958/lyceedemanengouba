import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  Ban,
  Check,
  CircleAlert,
  CircleHelp,
  Clock,
  Hourglass,
  Mail,
  SearchCheck,
  UserX,
  type LucideIcon,
} from "lucide-react";
import type { LessonRow } from "@/lib/teacher-attendance/types";
import { cn } from "@/lib/utils";

const QUIET = "border text-muted-foreground";
const WARN =
  "border border-[#8a5a00] bg-[#fff4d6] text-[#6b4500] dark:border-[#f4b740] dark:bg-transparent dark:text-[#f4b740]";
const GOOD = "bg-[var(--state-visaed-soft)] text-[var(--state-visaed)]";
const INFO = "bg-[var(--state-signed-soft)] text-[var(--state-signed)]";
const BAD = "bg-[var(--state-late-soft)] text-[var(--state-late)]";

const LOOKS: Record<LessonRow["state"], { icon: LucideIcon; look: string }> = {
  present: { icon: Check, look: GOOD },
  late: { icon: Clock, look: WARN },
  to_confirm: { icon: CircleAlert, look: WARN },
  awaiting: { icon: Mail, look: BAD },
  under_review: { icon: SearchCheck, look: INFO },
  justified: { icon: BadgeCheck, look: GOOD },
  unjustified: { icon: UserX, look: BAD },
  cancelled: { icon: Ban, look: QUIET },
  next: { icon: Clock, look: QUIET },
  waiting: { icon: Hourglass, look: QUIET },
  unknown: { icon: CircleHelp, look: QUIET },
  announced: { icon: Mail, look: INFO },
};

/** Always in words: colour alone says nothing to some readers. */
export function AttendanceBadge({ state }: { state: LessonRow["state"] }) {
  const t = useTranslations("teacherAttendance.states");
  const { icon: Icon, look } = LOOKS[state];
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold",
        look
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {t(state)}
    </span>
  );
}
