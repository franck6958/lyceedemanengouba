"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  Ban,
  Clock,
  type LucideIcon,
  MessageSquareWarning,
  TriangleAlert,
} from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { Pager, usePaged } from "@/components/pager";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type RecentSanction = {
  id: string;
  type: string;
  reason: string;
  date: Date;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    className: string | null;
    photoUrl: string | null;
  };
};

/** Two rows of three on a wide screen. */
const SHOWN = 6;

/** Types are free text, in French or in English: the usual ones get their own
 *  soft colour, from the lightest sanction to the heaviest. */
const TONES: { type: RegExp; icon: LucideIcon; tone: string }[] = [
  {
    type: /exclu|renvoi|suspen|expuls/i,
    icon: Ban,
    tone: "bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200",
  },
  {
    type: /bl[aâ]me|reprimand/i,
    icon: MessageSquareWarning,
    tone: "bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-200",
  },
  {
    type: /consigne|retenue|detention/i,
    icon: Clock,
    tone: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
  },
  {
    type: /avertissement|warning/i,
    icon: TriangleAlert,
    tone: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
  },
];
const OTHER = { icon: TriangleAlert, tone: "bg-brand-soft text-brand-ink" };

export function RecentSanctions({ sanctions }: { sanctions: RecentSanction[] }) {
  const t = useTranslations("discipline");
  const format = useFormatter();
  const { rows, pager } = usePaged(sanctions, SHOWN);

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ id, type, reason, date, student }) => {
          const { icon: Icon, tone } =
            TONES.find((known) => known.type.test(type)) ?? OTHER;
          return (
            <li key={id} className="min-w-0">
              <Link
                href={`/students/${student.id}?tab=life`}
                className="flex h-full flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm transition-colors outline-none hover:border-brand-ink/30 hover:bg-brand-soft/50 focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <span className="flex items-center gap-3">
                  {student.photoUrl ? (
                    <StudentPhoto
                      src={student.photoUrl}
                      className="size-11 rounded-full ring-1 ring-border"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink"
                    >
                      {`${student.lastName.charAt(0)}${student.firstName.charAt(0)}`.toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold wrap-break-word">
                      {student.lastName} {student.firstName}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        student.className,
                        format.dateTime(date, {
                          dateStyle: "medium",
                          // Calendar dates are stored at midnight UTC.
                          timeZone: "UTC",
                        }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </span>
                <span className="flex flex-col items-start gap-1.5">
                  <span
                    className={cn(
                      "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                      tone
                    )}
                  >
                    <Icon aria-hidden className="size-3.5 shrink-0" />
                    <span className="min-w-0 wrap-break-word">{type}</span>
                  </span>
                  <span className="line-clamp-2 min-w-0 text-sm wrap-break-word text-muted-foreground">
                    {reason}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {sanctions.length > SHOWN && (
        <Pager {...pager} label={t("sanctionPages")} />
      )}
    </div>
  );
}
