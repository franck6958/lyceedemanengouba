import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Panel } from "@/components/lesson-book/ui";
import { Link } from "@/i18n/navigation";
import type { SessionProfile } from "@/lib/auth/session";
import { getCopyTargets, getPreviousSession } from "@/lib/lesson-book/queries";
import type { SessionValues } from "@/lib/validation/lesson-book";

/** The session before this one, and the other classes to copy it to. */
export async function SessionAside({
  profile,
  values,
  noteId,
}: {
  profile: SessionProfile;
  values: SessionValues;
  /** Null while it has not been saved: nothing to copy yet. */
  noteId: string | null;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("lessonBook"),
    getFormatter(),
    getLocale(),
  ]);
  const [previous, targets] = await Promise.all([
    getPreviousSession(profile, values),
    noteId ? getCopyTargets(profile, locale, values) : [],
  ]);
  const day = (date: Date) =>
    format.dateTime(date, {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <>
      <Panel title={t("previous")}>
        {previous ? (
          <>
            <p className="text-sm text-muted-foreground first-letter:uppercase">
              {day(previous.date)}
            </p>
            <p className="line-clamp-6 break-words whitespace-pre-line">
              {previous.lesson}
            </p>
            {previous.homework && (
              <p className="mt-2 break-words">
                <strong>{t("fields.homework")} :</strong> {previous.homework}
              </p>
            )}
          </>
        ) : (
          <p>{t("noPrevious")}</p>
        )}
      </Panel>
      {targets.length > 0 && (
        <Panel title={t("copyTitle")}>
          <ul className="flex flex-col gap-2">
            {targets.map((c) => (
              <li key={c.id}>
                {c.slot ? (
                  <Link
                    href={`/lesson-book/session/new?${new URLSearchParams({
                      class: c.id,
                      subject: values.subjectId,
                      date: c.slot.date,
                      start: c.slot.startTime,
                      end: c.slot.endTime,
                      from: noteId!,
                    })}`}
                    className="flex min-h-11 flex-col justify-center rounded-xl border border-input px-3 py-2 hover:bg-brand-soft"
                  >
                    <strong>{c.name}</strong>
                    <span className="text-sm">
                      {day(new Date(c.slot.date))}, {c.slot.startTime}
                    </span>
                  </Link>
                ) : (
                  <p>
                    <strong>{c.name}</strong> · {t("copyNoSlot")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
