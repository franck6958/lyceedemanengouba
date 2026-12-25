import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  Differences,
  SessionContent,
} from "@/components/lesson-book/session-content";
import { SessionForm } from "@/components/lesson-book/session-form";
import { Notice, Panel, StateBadge } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { getExistingForm, getSessionDetail } from "@/lib/lesson-book/queries";
import {
  canAskCorrection,
  canComment,
  canReview,
  canWrite,
  LESSON_BOOK_ROLES,
} from "@/lib/lesson-book/rules";
import { SessionAside } from "../aside";
import { CommentForm, ReviewButtons } from "./session-actions";

export default async function SessionPage({
  params,
  searchParams,
}: PageProps<"/[locale]/lesson-book/session/[id]">) {
  const profile = await requireRole(...LESSON_BOOK_ROLES);
  const [{ id }, { correct }, locale, t, format] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    getTranslations("lessonBook"),
    getFormatter(),
  ]);
  const s = await getSessionDetail(profile, locale, id);
  if (!s) notFound();

  const pending = s.corrections.find((c) => c.status === "pending");
  const mayCorrect = canAskCorrection(s.actor, s) && !pending;
  const at = (date: string) =>
    format.dateTime(new Date(date), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Douala",
    });
  const day = format.dateTime(new Date(s.values.date), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const history = (
    <>
      {s.reviews.length > 0 && (
        <Panel title={t("visaTitle")}>
          <ul className="flex flex-col gap-3">
            {s.reviews.map((r) => (
              <li key={r.id}>
                <p className="font-semibold">
                  {t(r.decision === "visaed" ? "visaBy" : "returnedBy", {
                    name: r.by,
                  })}
                </p>
                <p className="text-sm text-muted-foreground">{at(r.at)}</p>
                {r.remark && (
                  <p className="break-words whitespace-pre-line">{r.remark}</p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {s.corrections.length > 0 && (
        <Panel title={t("correction.history")}>
          <ul className="flex flex-col gap-4">
            {s.corrections.map((c) => (
              <li key={c.id}>
                <p className="font-semibold">
                  {t(`correction.${c.status}`)} · {c.by}
                </p>
                <p className="text-sm text-muted-foreground">
                  {at(c.at)}
                  {c.decidedAt &&
                    ` → ${c.decidedBy ?? "—"}, ${at(c.decidedAt)}`}
                </p>
                <p className="break-words">
                  {t("correction.reason")} : {c.reason}
                </p>
                <details className="mt-1">
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand-ink underline">
                    {t("showChanges")}
                  </summary>
                  <Differences
                    before={c.before}
                    after={c.after}
                    labels={[t("before"), t("after")]}
                  />
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {(s.comments.length > 0 || canComment(s.actor, s)) && (
        <Panel title={t("comments")}>
          <ul className="flex flex-col gap-3">
            {s.comments.map((c) => (
              <li key={c.id}>
                <p className="text-sm text-muted-foreground">
                  {c.by}, {at(c.at)}
                </p>
                <p className="break-words whitespace-pre-line">{c.text}</p>
              </li>
            ))}
          </ul>
          {canComment(s.actor, s) && <CommentForm id={s.id} />}
        </Panel>
      )}
      {s.revisions.length > 0 && (
        <Panel title={t("versions")}>
          <ul className="flex flex-col gap-2">
            {s.revisions.map((r) => (
              <li key={r.id}>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center">
                    {t(r.reason === "conflict" ? "versionConflict" : "versionEdited", {
                      date: at(r.at),
                      name: r.by,
                    })}
                  </summary>
                  <Differences
                    before={r.content}
                    after={s.values}
                    labels={[t("thatVersion"), t("currentVersion")]}
                  />
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );

  const correcting = correct !== undefined && mayCorrect;
  if (canWrite(s.actor, s) || correcting) {
    const data = await getExistingForm(profile, locale, id);
    if (!data) notFound();
    const last = s.reviews[0];
    return (
      <>
        {s.status === "draft" && last?.decision === "returned" && (
          <Notice tone="late">
            <strong>{t("returnedBy", { name: last.by })}</strong> {last.remark}
          </Notice>
        )}
        <SessionForm
          // A new version on the server starts the form again.
          key={`${id}:${data.version}:${correcting}`}
          user={profile.id}
          data={data}
          correction={correcting}
        >
          <SessionAside profile={profile} values={data.values} noteId={id} />
          {history}
        </SessionForm>
      </>
    );
  }

  const facts: [string, string | null][] = [
    [t("fields.sequenceId"), s.sequence],
    [t("fields.module"), s.module],
    [t("situationFamily"), s.situationFamily],
    [t("fields.syllabusLessonId"), s.title],
    [t("fields.kind"), t(`kinds.${s.values.kind}`)],
    [t("fields.completed"), s.title && t(s.values.completed ? "yes" : "no")],
    [
      t("fields.enrolledCount"),
      s.values.enrolledCount === null ? null : String(s.values.enrolledCount),
    ],
    [
      t("fields.absentCount"),
      s.values.absentCount === null ? null : String(s.values.absentCount),
    ],
  ];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <article className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">
              {s.className} · {s.subject}
            </h2>
            <p className="text-muted-foreground first-letter:uppercase">
              {day}
              {s.values.startTime && `, ${s.values.startTime} – ${s.values.endTime}`}
            </p>
            <p>{s.teacher}</p>
          </div>
          <StateBadge state={s.status} />
        </header>
        {pending && <Notice>{t("correction.waiting")}</Notice>}
        <Panel title={t("sections.place")}>
          <dl className="grid gap-3 sm:grid-cols-2">
            {facts.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt className="text-sm font-semibold text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="break-words">{value}</dd>
                  </div>
                )
            )}
          </dl>
        </Panel>
        <Panel title={t("sections.content")}>
          <SessionContent values={s.values} />
        </Panel>
        {canReview(s.actor, s) && (
          <ReviewButtons id={s.id} version={s.version} />
        )}
        {mayCorrect && (
          <Button asChild variant="outline" className="sm:self-start">
            <Link href={`/lesson-book/session/${s.id}?correct=1`}>
              {t("correction.ask")}
            </Link>
          </Button>
        )}
      </article>
      <aside className="flex min-w-0 flex-col gap-4">
        <Panel title={t("signature.title")}>
          <p className="font-semibold">{s.teacher}</p>
          <p>{s.signedAt ? t("signature.on", { date: at(s.signedAt) }) : "—"}</p>
          {s.deviceSignedAt && (
            <p className="text-sm text-muted-foreground">
              {t("signature.device", { date: at(s.deviceSignedAt) })}
            </p>
          )}
        </Panel>
        {s.actor.staffId === s.staffId && s.actor.role === "enseignant" && (
          <SessionAside profile={profile} values={s.values} noteId={s.id} />
        )}
        {history}
      </aside>
    </div>
  );
}
