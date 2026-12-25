import { getFormatter, getTranslations } from "next-intl/server";
import { FileImage } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getPendingExcuses } from "@/lib/absence-excuses";
import { ExcuseAnswer } from "./excuse-answer";

/** Explanations sent by parents, to accept or refuse; nothing when none waits. */
export async function PendingExcuses({
  establishmentId,
}: {
  establishmentId: string;
}) {
  const [t, format, excuses] = await Promise.all([
    getTranslations("discipline.excuses"),
    getFormatter(),
    getPendingExcuses(establishmentId),
  ]);
  if (excuses.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-bold tracking-tight">
        {t("title", { count: excuses.length })}
      </h2>
      <ul className="grid gap-4 lg:grid-cols-2">
        {excuses.map((e) => (
          <li
            key={e.id}
            className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
              <p className="font-bold wrap-break-word">
                <Link
                  href={`/students/${e.studentId}?tab=life`}
                  className="underline-offset-4 hover:underline"
                >
                  {e.name}
                </Link>
                {e.className && (
                  <span className="font-medium text-muted-foreground">
                    {" "}
                    · {e.className}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("sentOn", {
                  date: format.dateTime(e.createdAt, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Africa/Douala",
                  }),
                })}
              </p>
            </div>
            <p className="text-sm">
              <span className="font-semibold">
                {t("absentOn", { count: e.days.length })}
              </span>{" "}
              {e.days
                .map((day) =>
                  format.dateTime(day, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    timeZone: "UTC",
                  })
                )
                .join(", ")}
            </p>
            <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm wrap-break-word whitespace-pre-line">
              {e.reason}
            </p>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
              {e.hasPhoto ? (
                <a
                  href={`/api/absence-excuses/${e.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-ink underline-offset-4 hover:underline"
                >
                  <FileImage aria-hidden className="size-4" />
                  {t("seePhoto")}
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">{t("noPhoto")}</p>
              )}
              <ExcuseAnswer id={e.id} name={e.name} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
