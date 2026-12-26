import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Paperclip } from "lucide-react";
import type { ExcuseRow } from "@/lib/teacher-attendance/types";
import { cn } from "@/lib/utils";
import { useMoments } from "./lesson-line";

/** An explanation or an announced absence, with the lessons it is about. */
export function ExcuseCard({
  excuse: e,
  named = false,
  children,
}: {
  excuse: ExcuseRow;
  /** With the teacher's name, for the administration. */
  named?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("teacherAttendance");
  const { day, at } = useMoments();
  const kind = t(e.announced ? "excuses.announced" : "excuses.explained");
  return (
    <article className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="font-bold wrap-break-word">
            {named ? e.teacher : kind}
          </h3>
          <p className="text-sm text-muted-foreground">
            {named && `${kind} · `}
            {t("excuses.sentOn", { date: at(e.createdAt) })}
          </p>
        </div>
        <span
          className={cn(
            "rounded-md px-2 py-1 text-sm font-semibold",
            e.status === "accepted" &&
              "bg-[var(--state-visaed-soft)] text-[var(--state-visaed)]",
            e.status === "refused" &&
              "bg-[var(--state-late-soft)] text-[var(--state-late)]",
            e.status === "pending" &&
              "bg-[var(--state-signed-soft)] text-[var(--state-signed)]"
          )}
        >
          {t(`excuses.status.${e.status}`)}
        </span>
      </div>
      <p className="wrap-break-word whitespace-pre-line">
        <strong>{t(`reasons.${e.reason}`)}</strong>
        {e.comment && ` : ${e.comment}`}
      </p>
      {e.startsAt && e.endsAt && (
        <p>{t("excuses.period", { from: at(e.startsAt), to: at(e.endsAt) })}</p>
      )}
      {e.lessons.length > 0 && (
        <ul className="flex flex-col gap-1">
          {e.lessons.map((l) => (
            <li key={l.id} className="wrap-break-word">
              <span className="tabular-nums">
                {day(l.date)}, {l.startTime} – {l.endTime}
              </span>
              {" · "}
              {l.label}
            </li>
          ))}
        </ul>
      )}
      {e.proofType ? (
        <a
          href={`/api/teacher-attendance/proof/${e.id}`}
         
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-brand-ink underline"
        >
          <Paperclip aria-hidden className="size-4" />
          {t("excuses.seeProof")}
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">{t("excuses.noProof")}</p>
      )}
      {e.reply && (
        <p className="rounded-lg bg-muted px-3 py-2 wrap-break-word whitespace-pre-line">
          {t("excuses.answer", { reply: e.reply })}
        </p>
      )}
      {children}
    </article>
  );
}
