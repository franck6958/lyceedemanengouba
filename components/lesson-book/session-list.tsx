import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { SessionRow } from "@/lib/lesson-book/types";
import { StateBadge } from "./ui";

/** Sessions one under the other: the same on a phone and a wide screen. */
export function SessionList({
  rows,
  hrefs,
  showDate = false,
  showTeacher = false,
}: {
  rows: SessionRow[];
  /** Null where there is nothing to open. */
  hrefs: (string | null)[];
  showDate?: boolean;
  showTeacher?: boolean;
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {rows.map((r, i) => {
        const href = hrefs[i];
        const content = (
          <>
            <span className="w-28 shrink-0 font-semibold tabular-nums">
              {showDate && (
                <span className="block">
                  {format.dateTime(new Date(r.date), {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    timeZone: "UTC",
                  })}
                </span>
              )}
              <span className={showDate ? "font-normal" : ""}>
                {r.startTime || "—"}
                {r.endTime && ` – ${r.endTime}`}
              </span>
            </span>
            <span className="min-w-0 flex-1 basis-40">
              <span className="block font-bold">
                {r.className} · {r.subject}
              </span>
              {showTeacher && (
                <span className="block text-sm text-muted-foreground">
                  {r.teacher ?? t("noTeacher")}
                </span>
              )}
              {(r.title || r.lesson) && (
                <span className="line-clamp-2 break-words">
                  {r.title ?? r.lesson}
                </span>
              )}
              {r.homework && r.dueDate && (
                <span className="line-clamp-1 text-sm text-muted-foreground">
                  {t("homeworkFor", {
                    date: format.dateTime(new Date(r.dueDate), {
                      day: "numeric",
                      month: "long",
                      timeZone: "UTC",
                    }),
                  })}{" "}
                  {r.homework}
                </span>
              )}
              {r.returned && (
                <span className="mt-1 block font-semibold text-destructive">
                  {t("returnedBecause", { remark: r.returned })}
                </span>
              )}
            </span>
            <StateBadge state={r.state} />
            {href && (
              <ChevronRight
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground max-sm:hidden"
              />
            )}
          </>
        );
        const look =
          "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5";
        return (
          <li key={`${r.key}:${r.startTime}`}>
            {href ? (
              <Link href={href} className={`${look} hover:bg-muted`}>
                {content}
              </Link>
            ) : (
              <div className={look}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
