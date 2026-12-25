"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { BadgeCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Differences } from "@/components/lesson-book/session-content";
import { Panel } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { STEP_KINDS } from "@/lib/lesson-book/rules";
import type { CorrectionRow, VisaRow } from "@/lib/lesson-book/types";
import { decideCorrection, reviewSessions } from "../actions";
import { ReviewButtons } from "../session/[id]/session-actions";

/** At most this many in one visa, as the server accepts. */
const BATCH = 200;

export function VisaQueue({
  rows,
  corrections,
}: {
  rows: VisaRow[];
  corrections: CorrectionRow[];
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Everything in order starts ticked; the rest is looked at one by one.
  const [off, setOff] = useState<Set<string>>(new Set());
  const conform = rows.filter((r) => r.flags.length === 0).slice(0, BATCH);
  const examine = rows.filter((r) => r.flags.length > 0);
  const chosen = conform.filter((r) => !off.has(r.noteId!));

  const day = (date: string) =>
    format.dateTime(new Date(date), {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const head = (r: VisaRow) => (
    <span className="min-w-0 flex-1">
      <span className="block font-bold">
        {r.className} · {r.subject}
      </span>
      <span className="block text-sm text-muted-foreground">
        {r.teacher}, {day(r.date)} {r.startTime} – {r.endTime}
      </span>
      {r.title && <span className="block break-words">{r.title}</span>}
    </span>
  );
  const body = (r: VisaRow) => (
    <div className="flex flex-col gap-2">
      <p className="break-words whitespace-pre-line">{r.lesson}</p>
      {STEP_KINDS.filter((s) => r.steps[s]).map((s) => (
        <p key={s} className="break-words whitespace-pre-line">
          <strong>{t(`steps.${s}`)} :</strong> {r.steps[s]}
        </p>
      ))}
      {r.homework && (
        <p className="break-words">
          <strong>{t("fields.homework")} :</strong> {r.homework}
        </p>
      )}
      {r.absentCount !== null && r.enrolledCount !== null && (
        <p>
          {t("absentOf", { absent: r.absentCount, enrolled: r.enrolledCount })}
        </p>
      )}
      <Link
        href={`/lesson-book/session/${r.noteId}`}
        className="inline-flex min-h-11 items-center self-start font-semibold text-brand-ink underline"
      >
        {t("openSession")}
      </Link>
    </div>
  );

  return (
    <>
      {corrections.length > 0 && (
        <Panel title={`${t("correction.title")} (${corrections.length})`}>
          <ul className="flex flex-col gap-5">
            {corrections.map((c) => (
              <li key={c.id} className="flex flex-col gap-3">
                <div>
                  <p className="font-bold">{c.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.teacher}, {day(c.date)}
                  </p>
                  <p className="break-words">
                    <strong>{t("correction.reason")} :</strong> {c.reason}
                  </p>
                </div>
                <Differences
                  before={c.before}
                  after={c.after}
                  labels={[t("before"), t("after")]}
                />
                <div className="flex flex-col gap-3 sm:flex-row">
                  {[true, false].map((accept) => (
                    <Button
                      key={String(accept)}
                      variant={accept ? "default" : "outline"}
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await decideCorrection(c.id, accept);
                          if ("error" in result) {
                            toast.error(t(`errors.${result.error}`));
                          } else {
                            toast.success(
                              t(accept ? "correction.accepted" : "correction.refused")
                            );
                          }
                          router.refresh();
                        })
                      }
                    >
                      {t(accept ? "correction.accept" : "correction.refuse")}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {examine.length > 0 && (
        <Panel title={`${t("examine")} (${examine.length})`}>
          <ul className="flex flex-col gap-4">
            {examine.map((r) => (
              <li key={r.noteId} className="rounded-lg border p-4">
                {head(r)}
                <ul className="my-3 flex flex-col gap-1">
                  {r.flags.map((f) => (
                    <li key={f.kind} className="flex items-start gap-2 font-semibold">
                      <TriangleAlert
                        aria-hidden
                        className="mt-0.5 size-5 shrink-0 text-[#8a5a00] dark:text-gold"
                      />
                      {t(`flags.${f.kind}`, {
                        detail: f.detail,
                        done: f.detail.split("/")[0] ?? "",
                        due: f.detail.split("/")[1] ?? "",
                      })}
                    </li>
                  ))}
                </ul>
                <div className="mb-4">{body(r)}</div>
                <ReviewButtons id={r.noteId!} version={r.version} />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {conform.length > 0 && (
        <Panel
          title={`${t("conform")} (${conform.length})`}
          action={
            <Button
              disabled={isPending || chosen.length === 0}
              onClick={() =>
                startTransition(async () => {
                  const result = await reviewSessions(
                    chosen.map((r) => ({ id: r.noteId!, version: r.version })),
                    "visaed"
                  );
                  if ("error" in result) {
                    toast.error(t(`errors.${result.error}`));
                    return;
                  }
                  toast.success(t("visaCount", { count: result.done }));
                  if (result.skipped > 0) {
                    toast.warning(t("visaSkipped", { count: result.skipped }));
                  }
                  router.refresh();
                })
              }
            >
              <BadgeCheck />
              {t("visaChosen", { count: chosen.length })}
            </Button>
          }
        >
          <p className="mb-3 text-muted-foreground">{t("conformHint")}</p>
          <ul className="divide-y">
            {conform.map((r) => (
              <li key={r.noteId} className="py-3">
                <div className="flex items-start gap-3">
                  <label className="-m-2 grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--primary)]"
                      aria-label={t("select", {
                        name: `${r.className}, ${r.subject}, ${day(r.date)}`,
                      })}
                      checked={!off.has(r.noteId!)}
                      onChange={(e) => {
                        const next = new Set(off);
                        if (e.target.checked) next.delete(r.noteId!);
                        else next.add(r.noteId!);
                        setOff(next);
                      }}
                    />
                  </label>
                  <details className="min-w-0 flex-1">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                      {head(r)}
                      <span className="text-sm font-semibold text-brand-ink underline">
                        {t("read")}
                      </span>
                    </summary>
                    <div className="mt-3 border-l-2 pl-4">{body(r)}</div>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
