import { useFormatter, useTranslations } from "next-intl";
import {
  LESSON_STEPS,
  type ContentField,
  type SessionContent,
} from "@/lib/lesson-session";
import type { SessionDetail } from "@/lib/lesson-sessions";

/** The text of one field, whatever its kind. */
export function useFieldText() {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  return (field: ContentField, content: Partial<SessionContent>): string => {
    if (field === "steps")
      return LESSON_STEPS.filter((s) => content.steps?.[s])
        .map((s) => `${t(`steps.${s}`)} : ${content.steps![s]}`)
        .join("\n");
    if (field === "kind") return content.kind ? t(`kinds.${content.kind}`) : "";
    const value = content[field];
    if (field === "dueDate" && value)
      return format.dateTime(new Date(value), {
        dateStyle: "full",
        timeZone: "UTC",
      });
    return value ?? "";
  };
}

/** Everything written about a session, empty parts left out. */
export function SessionView({ session: s }: { session: SessionDetail }) {
  const t = useTranslations("lessonBook");
  const text = useFieldText();
  const c = s.content;
  const parts: { title: string; fields: ContentField[] }[] = [
    { title: t("parts.content"), fields: ["title", "lesson", "steps"] },
    {
      title: t("parts.skill"),
      fields: ["context", "expectedAction", "resources"],
    },
    { title: t("parts.materials"), fields: ["materials"] },
    { title: t("parts.homework"), fields: ["homework", "dueDate"] },
    { title: t("parts.follow"), fields: ["observations", "remediation"] },
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 rounded-2xl border bg-card p-5 text-sm shadow-sm sm:grid-cols-4">
        {[
          [t("kind"), t(`kinds.${c.kind}`)],
          [t("sequence"), s.sequence ?? "—"],
          [t("enrolled"), s.enrolledCount ?? "—"],
          [t("absent"), s.absentCount ?? "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {parts.map(({ title, fields }) => {
        const filled = fields.filter((f) => text(f, c));
        return filled.length === 0 ? null : (
          <section
            key={title}
            className="rounded-2xl border bg-card p-5 shadow-sm"
          >
            <h2 className="font-bold">{title}</h2>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              {filled.map((f) => (
                <div key={f}>
                  <dt className="text-xs font-semibold text-muted-foreground">
                    {t(`fields.${f}`)}
                  </dt>
                  <dd className="whitespace-pre-line wrap-anywhere">
                    {text(f, c)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </>
  );
}

/** Before and after of a correction, field by field. */
export function Changes({
  before,
  after,
}: {
  before: Partial<SessionContent>;
  after: Partial<SessionContent>;
}) {
  const t = useTranslations("lessonBook");
  const text = useFieldText();
  return (
    <dl className="flex flex-col gap-3 text-sm">
      {(Object.keys(after) as ContentField[]).map((f) => (
        <div key={f}>
          <dt className="font-semibold">{t(`fields.${f}`)}</dt>
          <dd className="mt-1 rounded-lg bg-destructive/10 px-3 py-2 whitespace-pre-line wrap-anywhere">
            <b className="block text-xs">{t("before")}</b>
            {text(f, before) || "—"}
          </dd>
          <dd className="mt-1 rounded-lg bg-success/10 px-3 py-2 whitespace-pre-line wrap-anywhere">
            <b className="block text-xs">{t("after")}</b>
            {text(f, after) || "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Signature, visas, returns and corrections, for the staff only. */
export function History({ session: s }: { session: SessionDetail }) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const at = (date: string) =>
    format.dateTime(new Date(date), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  if (!s.signedAt && s.reviews.length === 0) return null;
  return (
    <section className="rounded-2xl border bg-card p-5 text-sm shadow-sm">
      <h2 className="font-bold">{t("history")}</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {s.corrections.map((c) => (
          <li key={c.id}>
            <p className="font-semibold">{t(`correctionStates.${c.status}`)}</p>
            <p className="text-xs text-muted-foreground">
              {[at(c.at), c.by].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1 wrap-anywhere">
              {t("reasonIs", { reason: c.reason })}
            </p>
            {c.reply && (
              <p className="mt-1 wrap-anywhere">
                {t("replyIs", { reply: c.reply })}
              </p>
            )}
            <details className="mt-1">
              <summary className="cursor-pointer py-1 font-semibold text-brand-ink">
                {t("seeChanges")}
              </summary>
              <Changes before={c.before} after={c.after} />
            </details>
          </li>
        ))}
        {s.reviews.map((r) => (
          <li key={r.id}>
            <p className="font-semibold">{t(`decisions.${r.decision}`)}</p>
            <p className="text-xs text-muted-foreground">
              {[at(r.at), r.by].filter(Boolean).join(" · ")}
            </p>
            {r.remark && (
              <p className="mt-1 whitespace-pre-line wrap-anywhere">
                {r.remark}
              </p>
            )}
          </li>
        ))}
        {s.signedAt && (
          <li>
            <p className="font-semibold">{t("signedOn")}</p>
            <p className="text-xs text-muted-foreground">
              {[at(s.signedAt), s.teacher].filter(Boolean).join(" · ")}
            </p>
          </li>
        )}
      </ul>
    </section>
  );
}
