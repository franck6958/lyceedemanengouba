import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { NotebookPen } from "lucide-react";
import type { LessonEntry } from "@/lib/lesson-book";

/** One lesson of the lesson book, with the work it gives. */
export function LessonCard({
  entry: e,
  withClass = false,
  children,
}: {
  entry: LessonEntry;
  /** Staff pages mix several classes. */
  withClass?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  return (
    <li className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="min-w-0 flex-1">
        <p className="font-bold wrap-anywhere">
          {withClass ? `${e.className} · ${e.subject}` : e.subject}
        </p>
        {(e.teacher || e.hours) && (
          <p className="text-xs text-muted-foreground">
            {[e.hours, e.teacher].filter(Boolean).join(" · ")}
          </p>
        )}
        {e.title && (
          <p className="mt-2 text-sm font-semibold wrap-anywhere">{e.title}</p>
        )}
        <p className="mt-2 text-sm whitespace-pre-line wrap-anywhere">
          {e.lesson}
        </p>
        {e.homework && e.dueDate && (
          <div className="mt-3 rounded-xl bg-brand-soft px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
              <NotebookPen aria-hidden className="size-4 shrink-0" />
              {t("dueOn", {
                date: format.dateTime(new Date(e.dueDate), {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                }),
              })}
            </p>
            <p className="mt-1 text-sm whitespace-pre-line wrap-anywhere">
              {e.homework}
            </p>
          </div>
        )}
      </div>
      {children}
    </li>
  );
}
