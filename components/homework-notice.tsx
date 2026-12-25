import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, NotebookText } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { getHomeworkDue } from "@/lib/lesson-book/portal";
import { getPortalStudents } from "@/lib/portal";

/** The next homework on a family's home page; nothing when there is none. */
export async function HomeworkNotice({ profile }: { profile: SessionProfile }) {
  const [t, format, locale, students] = await Promise.all([
    getTranslations("lessonBook"),
    getFormatter(),
    getLocale(),
    getPortalStudents(profile),
  ]);
  const homework = await getHomeworkDue(
    [...new Set(students.flatMap((s) => s.classId ?? []))],
    locale,
    3
  );
  if (homework.length === 0) return null;

  return (
    <section
      aria-label={t("toDo")}
      className="rounded-2xl border bg-card shadow-sm"
    >
      <ul className="divide-y">
        {homework.map((h) => {
          const child = students.find((s) => s.classId === h.classId);
          return (
            <li key={h.id}>
              <Link
                href={
                  profile.role === "parent" && child
                    ? `/me/homework?child=${child.id}`
                    : "/me/homework"
                }
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft sm:px-5"
              >
                <NotebookText
                  aria-hidden
                  className="size-5 shrink-0 text-brand-ink"
                />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-bold">
                    {t("homeworkIn", { subject: h.subject })}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {[
                      students.length > 1 && h.className,
                      format.dateTime(new Date(h.dueDate!), {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      }),
                      h.homework,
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
