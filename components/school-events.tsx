import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronRight, Gavel, NotebookPen } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { getNextEvents } from "@/lib/events";

/** How long before an exam or a council the home pages mention it. */
const NOTICE_DAYS = 14;

/** The exams and councils of the next days; nothing when there are none. */
export async function EventNotice({ profile }: { profile: SessionProfile }) {
  const [t, format, events] = await Promise.all([
    getTranslations("calendar"),
    getFormatter(),
    getNextEvents(profile, NOTICE_DAYS),
  ]);
  if (events.length === 0) return null;

  const options = {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  } as const;
  return (
    <section
      aria-label={t("nextTitle")}
      className="rounded-2xl border bg-card shadow-sm"
    >
      <ul className="divide-y">
        {events.map((e) => {
          const Icon = e.kind === "exam" ? NotebookPen : Gavel;
          return (
            <li key={e.id}>
              <Link
                href={`/calendar?month=${e.start.slice(0, 7)}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <Icon aria-hidden className="size-5 shrink-0 text-brand-ink" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-bold">{e.title}</span>
                  <span className="block text-muted-foreground">
                    {[
                      e.className,
                      e.start === e.end
                        ? format.dateTime(new Date(e.start), options)
                        : format.dateTimeRange(
                            new Date(e.start),
                            new Date(e.end),
                            options
                          ),
                      e.startTime,
                      e.room,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
