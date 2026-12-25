import { CircleCheck, Clock, UserX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "@/components/link-pending";
import type { DayLesson } from "@/lib/attendance";
import { cn } from "@/lib/utils";

/** The lessons of the day, each with its own roll call. */
export function LessonTabs({
  href,
  lessons,
  current,
}: {
  href: string;
  lessons: DayLesson[];
  current: string;
}) {
  const t = useTranslations("discipline");
  const locale = useLocale();

  return (
    <nav aria-label={t("lessons")}>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {lessons.map(({ startTime, endTime, subject, teacher, call }) => {
          const active = startTime === current;
          const Icon = !call ? Clock : call.teacherAbsent ? UserX : CircleCheck;
          return (
            <li key={startTime}>
              <Link
                href={`${href}?at=${startTime}`}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full gap-2.5 rounded-2xl border bg-card p-3 shadow-sm transition-colors hover:border-brand-ink/40 hover:bg-brand-soft",
                  active && "border-brand-ink bg-brand-soft"
                )}
              >
                <LinkPending>
                  <Icon
                    aria-hidden
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      call && !call.teacherAbsent
                        ? "text-success"
                        : "text-warning"
                    )}
                  />
                </LinkPending>
                <span className="min-w-0 text-xs text-muted-foreground">
                  <span className="block font-semibold tabular-nums">
                    {startTime} – {endTime}
                  </span>
                  <span className="block text-sm font-semibold wrap-break-word text-foreground">
                    {subject
                      ? locale === "en"
                        ? subject.nameEn
                        : subject.nameFr
                      : t("lesson")}
                  </span>
                  {teacher && (
                    <span className="block wrap-break-word">
                      {teacher.lastName} {teacher.firstName}
                    </span>
                  )}
                  <span className="block">
                    {!call
                      ? t("notDone")
                      : call.teacherAbsent
                        ? t("teacherWasAbsent")
                        : t("absent", {
                            count: call.entries.filter((e) => !e.present)
                              .length,
                          })}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
