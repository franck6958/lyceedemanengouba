import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const TONES = {
  present: "text-success",
  late: "text-warning",
  absent: "text-destructive",
};

/** A student's roll calls of one day, lesson by lesson. */
export function LessonList({
  lessons,
}: {
  lessons: {
    id: string;
    hours: string;
    subject: string | null;
    status: keyof typeof TONES;
  }[];
}) {
  const t = useTranslations("portal.attendance");
  if (lessons.length === 0) return null;

  return (
    <ul className="mt-2.5 flex w-full flex-col gap-1.5 rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
      {lessons.map((l) => (
        <li key={l.id} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 wrap-break-word">
            <span className="text-muted-foreground tabular-nums">{l.hours}</span>
            {l.subject && ` · ${l.subject}`}
          </span>
          <span className={cn("shrink-0 font-semibold", TONES[l.status])}>
            {t(l.status)}
          </span>
        </li>
      ))}
    </ul>
  );
}
