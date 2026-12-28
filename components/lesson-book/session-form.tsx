"use client";

import { type ReactNode, useRef, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronDown, LoaderCircle, Signature } from "lucide-react";
import { toast } from "sonner";
import {
  askCorrection,
  deleteDraft,
} from "@/app/[locale]/(dashboard)/lesson-book/actions";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import { useRouter } from "@/i18n/navigation";
import {
  drop,
  keepTyping,
  queue,
  readTyping,
  send,
  type Sent,
  settle,
  useMounted,
  useOnline,
  useWaiting,
  type Waiting,
} from "@/lib/lesson-book/device";
import { LESSON_KINDS, STEP_KINDS } from "@/lib/lesson-book/rules";
import type { FormData } from "@/lib/lesson-book/types";
import {
  type SessionPayload,
  type SessionValues,
  sessionValuesSchema,
} from "@/lib/validation/lesson-book";
import { Differences } from "./session-content";
import { Field, Notice, Panel, Select } from "./ui";

type Props = {
  user: string;
  data: FormData;
  /** The session is visaed: what is written becomes a request. */
  correction?: boolean;
  /** Written from the page kept on the device. */
  offline?: boolean;
  onDone?: () => void;
  /** Beside the form: the previous session, copies to other classes. */
  children?: ReactNode;
};

export function SessionForm(props: Props) {
  const mounted = useMounted();
  const waiting = useWaiting(props.user);
  const t = useTranslations("common");
  // What the device holds comes first, and the server can't know it.
  if (!mounted) return <p role="status">{t("loading")}</p>;
  return (
    <Form
      {...props}
      waiting={
        props.correction
          ? undefined
          : waiting.find((w) => w.key === props.data.key)
      }
    />
  );
}

type Conflict = Extract<Sent, { error: "conflict" }>["server"];

function Form({
  user,
  data,
  correction = false,
  offline = false,
  onDone,
  children,
  waiting,
}: Props & { waiting?: Waiting }) {
  const t = useTranslations("lessonBook");
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const confirm = useConfirm();
  const online = useOnline();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const [start] = useState(() => {
    const typing = correction ? null : readTyping(user, data.key);
    const queued = waiting?.payload;
    return {
      // Typed after the last save, or saved and not sent, or the server's.
      values: typing?.values ?? queued?.values ?? data.values,
      id: queued?.id ?? data.noteId,
      clientId: queued?.clientId ?? typing?.clientId ?? crypto.randomUUID(),
      baseVersion:
        queued?.baseVersion ?? typing?.baseVersion ?? data.version,
      recovered: !!typing,
      wide: window.matchMedia("(min-width: 1024px)").matches,
    };
  });
  const [values, setValues] = useState(start.values);
  const [recovered, setRecovered] = useState(start.recovered);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [conflict, setConflict] = useState<{
    payload: SessionPayload;
    server: Conflict;
  } | null>(null);
  const [visaed, setVisaed] = useState<string | null>(null);

  const { options } = data;
  const signed = data.status === "signed";
  const lesson = options.lessons.find((l) => l.id === values.syllabusLessonId);

  const change = (patch: Partial<SessionValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    setErrors({});
    if (!correction) {
      keepTyping(user, data.key, {
        clientId: start.clientId,
        baseVersion: start.baseVersion,
        values: next,
        at: new Date().toISOString(),
      });
    }
  };
  const chooseLesson = (id: string) => {
    const next = options.lessons.find((l) => l.id === id);
    // Texts that came from the syllabus follow the lesson; one's own stay.
    const follow = (key: "context" | "expectedAction" | "resources") =>
      !values[key] || values[key] === lesson?.[key]
        ? (next?.[key] ?? "")
        : values[key];
    change({
      syllabusLessonId: id || null,
      completed: id ? values.completed : false,
      kind: next?.isPractical ? "practical" : values.kind,
      context: follow("context"),
      expectedAction: follow("expectedAction"),
      resources: follow("resources"),
    });
  };

  const check = (signing: boolean) => {
    const found: Record<string, string> = {};
    const parsed = sessionValuesSchema.safeParse(values);
    for (const issue of parsed.error?.issues ?? []) {
      const key = String(issue.path[0]);
      found[key] ??= t.has(`errors.${key}`)
        ? t(`errors.${key}`)
        : t("errors.field");
    }
    if (signing && !values.lesson.trim()) found.lesson = t("errors.lesson");
    if (correction && reason.trim().length < 3) {
      found.reason = t("errors.reason");
    }
    setErrors(found);
    const first = Object.keys(found)[0];
    if (!first) return true;
    // Its section may be folded.
    const field = form.current?.querySelector<HTMLElement>(`[name="${first}"]`);
    const section = field?.closest("details");
    if (section) section.open = true;
    field?.focus();
    return false;
  };

  const finish = (message: string) => {
    toast.success(message);
    if (onDone) return onDone();
    router.push(`/lesson-book?date=${values.date}`);
    router.refresh();
  };

  const receive = (result: Sent, payload: SessionPayload) => {
    if ("ok" in result) {
      keepTyping(user, data.key, null);
      drop(user, data.key);
      finish(t(result.status === "signed" ? "signedToast" : "draftSaved"));
      return;
    }
    if (result.error === "offline" || result.error === "signed_out") {
      const kept = queue(user, {
        key: data.key,
        label: `${options.className}, ${options.subject}, ${values.date} ${values.startTime}`,
        payload,
      });
      if (!kept) {
        toast.error(t("errors.deviceFull"));
        return;
      }
      keepTyping(user, data.key, null);
      setRecovered(false);
      const message = t(
        result.error === "offline" ? "keptOnDevice" : "signInToSend"
      );
      if (offline) finish(message);
      else toast.info(message);
      return;
    }
    if (result.error === "conflict") {
      setConflict({ payload, server: result.server });
      return;
    }
    if (result.error === "locked") {
      setVisaed(result.id);
      return;
    }
    toast.error(t(`errors.${result.error}`));
  };

  const submit = (action: "draft" | "sign") => {
    if (!check(action === "sign")) return;
    startTransition(async () => {
      if (correction) {
        const result = await attempt(askCorrection(data.noteId!, reason, values));
        if (result === null) return;
        if ("error" in result) {
          toast.error(t(`errors.${result.error}`));
          return;
        }
        toast.success(t("correctionSent"));
        router.push(`/lesson-book/session/${data.noteId}`);
        return;
      }
      const payload: SessionPayload = {
        id: start.id,
        clientId: start.clientId,
        mutationId: crypto.randomUUID(),
        baseVersion: start.baseVersion,
        action,
        deviceAt: navigator.onLine ? null : new Date().toISOString(),
        values,
      };
      receive(await send(user, payload), payload);
    });
  };

  const choose = (keep: "device" | "server") =>
    startTransition(async () => {
      if (!conflict) return;
      const result = await settle(user, conflict, keep);
      if ("ok" in result || result.error !== "conflict") {
        if ("ok" in result && !("status" in result)) {
          keepTyping(user, data.key, null);
          drop(user, data.key);
          finish(t("serverKept"));
        } else receive(result as Sent, conflict.payload);
        setConflict(null);
      } else setConflict({ ...conflict, server: result.server });
    });

  const remove = async () => {
    const yes = await confirm({
      title: t("deleteTitle"),
      description: t("deleteText"),
      confirmLabel: t("delete"),
      destructive: true,
    });
    if (!yes) return;
    startTransition(async () => {
      const result = await attempt(deleteDraft(data.noteId!));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      keepTyping(user, data.key, null);
      finish(t("deleted"));
    });
  };

  if (conflict) {
    return (
      <Panel title={t("conflict.title")}>
        <p className="mb-4">{t("conflict.text")}</p>
        <Differences
          before={conflict.server.values}
          after={conflict.payload.values}
          labels={[t("conflict.server"), t("conflict.device")]}
        />
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button disabled={isPending} onClick={() => choose("device")}>
            {t("conflict.keepDevice")}
          </Button>
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => choose("server")}
          >
            {t("conflict.keepServer")}
          </Button>
        </div>
      </Panel>
    );
  }
  if (visaed) {
    return (
      <LockedChange
        user={user}
        sessionKey={data.key}
        id={visaed}
        values={values}
        onDone={() => router.push(`/lesson-book/session/${visaed}`)}
      />
    );
  }

  const area = (
    key: "context" | "expectedAction" | "resources" | "observations" | "remediation" | "materials",
    rows = 2
  ) => (
    <Field label={t(`fields.${key}`)} error={errors[key]}>
      <Textarea
        name={key}
        rows={rows}
        value={values[key]}
        onChange={(e) => change({ [key]: e.target.value })}
      />
    </Field>
  );
  const number = (key: "enrolledCount" | "absentCount") => (
    <Field label={t(`fields.${key}`)} error={errors[key]}>
      <Input
        name={key}
        type="number"
        inputMode="numeric"
        min={0}
        max={500}
        value={values[key] ?? ""}
        aria-invalid={!!errors[key]}
        onChange={(e) =>
          change({
            [key]: e.target.value === "" ? null : Math.trunc(+e.target.value),
          })
        }
      />
    </Field>
  );
  const section = (title: string, open: boolean, content: ReactNode) => (
    <details open={open} className="group rounded-2xl border bg-card shadow-sm">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-5 text-base font-bold">
        {title}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="flex flex-col gap-4 px-5 pb-5">{content}</div>
    </details>
  );
  const day = format.dateTime(new Date(values.date), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <form
      ref={form}
      lang={locale}
      onSubmit={(e) => {
        e.preventDefault();
        submit("sign");
      }}
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <h2 className="text-lg font-bold">
            {options.className} · {options.subject}
          </h2>
          <p className="text-muted-foreground first-letter:uppercase">
            {day}, {values.startTime} – {values.endTime}
          </p>
        </div>
        {recovered && (
          <Notice>
            <p>{t("recovered")}</p>
            <button
              type="button"
              className="min-h-11 font-semibold text-brand-ink underline"
              onClick={() => {
                keepTyping(user, data.key, null);
                setValues(waiting?.payload.values ?? data.values);
                setRecovered(false);
              }}
            >
              {t("recoveredUndo")}
            </button>
          </Notice>
        )}
        {waiting && <Notice>{t("waitingHere")}</Notice>}
        {!online && !correction && <Notice>{t("offlineHint")}</Notice>}

        <Panel title={t("quick")}>
          <div className="flex flex-col gap-4">
            <Field
              label={t("fields.syllabusLessonId")}
              hint={options.lessons.length === 0 ? t("noSyllabus") : undefined}
            >
              <Select
                name="syllabusLessonId"
                value={values.syllabusLessonId ?? ""}
                disabled={options.lessons.length === 0}
                onChange={(e) => chooseLesson(e.target.value)}
              >
                <option value="">{t("noLesson")}</option>
                {options.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.number} · {l.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("fields.lesson")} error={errors.lesson}>
              <Textarea
                name="lesson"
                rows={4}
                value={values.lesson}
                placeholder={t("lessonPlaceholder")}
                aria-invalid={!!errors.lesson}
                onChange={(e) => change({ lesson: e.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
              <Field label={t("fields.homework")} error={errors.homework}>
                <Textarea
                  name="homework"
                  rows={2}
                  value={values.homework}
                  onChange={(e) =>
                    change({
                      homework: e.target.value,
                      dueDate:
                        values.dueDate ||
                        (options.nextDates.find((d) => d > values.date) ?? ""),
                    })
                  }
                />
              </Field>
              <Field label={t("fields.dueDate")} error={errors.dueDate}>
                <Input
                  name="dueDate"
                  type="date"
                  min={values.date}
                  value={values.dueDate}
                  aria-invalid={!!errors.dueDate}
                  onChange={(e) => change({ dueDate: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {number("enrolledCount")}
              {number("absentCount")}
            </div>
            {values.syllabusLessonId && (
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--primary)]"
                  checked={values.completed}
                  onChange={(e) => change({ completed: e.target.checked })}
                />
                <span className="font-semibold">{t("fields.completed")}</span>
              </label>
            )}
          </div>
        </Panel>

        {section(
          t("sections.place"),
          start.wide,
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("fields.date")} error={errors.date}>
                <Input
                  name="date"
                  type="date"
                  value={values.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </Field>
              {(["startTime", "endTime"] as const).map((key) => (
                <Field key={key} label={t(`fields.${key}`)} error={errors[key]}>
                  <Input
                    name={key}
                    type="time"
                    value={values[key]}
                    aria-invalid={!!errors[key]}
                    onChange={(e) => change({ [key]: e.target.value })}
                  />
                </Field>
              ))}
              <Field label={t("fields.sequenceId")}>
                <Select
                  name="sequenceId"
                  value={values.sequenceId ?? ""}
                  onChange={(e) =>
                    change({ sequenceId: e.target.value || null })
                  }
                >
                  <option value="">—</option>
                  {options.sequences.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("fields.kind")} className="sm:col-span-2">
                <Select
                  name="kind"
                  value={values.kind}
                  onChange={(e) =>
                    change({ kind: e.target.value as SessionValues["kind"] })
                  }
                >
                  {LESSON_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`kinds.${k}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {lesson && (
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">{t("fields.module")}</dt>
                  <dd>{lesson.module}</dd>
                </div>
                {lesson.situationFamily && (
                  <div>
                    <dt className="font-semibold">
                      {t(`entry.${options.entry}`)}
                    </dt>
                    <dd>{lesson.situationFamily}</dd>
                  </div>
                )}
              </dl>
            )}
          </>
        )}
        {section(
          t("sections.steps"),
          start.wide,
          <>
            <p className="text-muted-foreground">{t("stepsHint")}</p>
            {STEP_KINDS.map((s) => (
              <Field key={s} label={t(`steps.${s}`)}>
                <Textarea
                  rows={2}
                  value={values.steps[s] ?? ""}
                  onChange={(e) =>
                    change({ steps: { ...values.steps, [s]: e.target.value } })
                  }
                />
              </Field>
            ))}
          </>
        )}
        {section(
          t("sections.competence"),
          false,
          <>
            {area("context")}
            {area("expectedAction")}
            {area("resources")}
          </>
        )}
        {section(
          t("sections.after"),
          false,
          <>
            {area("materials")}
            {area("observations", 3)}
            {area("remediation")}
            <p className="text-sm text-muted-foreground">{t("privateHint")}</p>
          </>
        )}
        {correction && (
          <Panel title={t("correction.ask")}>
            <Field
              label={t("correction.reason")}
              hint={t("correction.hint")}
              error={errors.reason}
            >
              <Textarea
                name="reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </Panel>
        )}
        <div className="sticky bottom-20 z-10 flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-lg sm:flex-row lg:bottom-4">
          <Button type="submit" disabled={isPending} className="sm:flex-1">
            {isPending ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <Signature />
            )}
            {t(
              correction
                ? "correction.send"
                : signed
                  ? "saveSigned"
                  : "sign"
            )}
          </Button>
          {!signed && !correction && (
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => submit("draft")}
            >
              {t("saveDraft")}
            </Button>
          )}
          {data.status === "draft" && !offline && (
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={remove}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      </div>
      <aside className="flex min-w-0 flex-col gap-4">
        <Panel title={t("signature.title")}>
          <p>{t(correction ? "signature.correction" : "signature.text")}</p>
        </Panel>
        {children}
      </aside>
    </form>
  );
}

/** Written on the device while the censeur gave the visa: the text is not
 *  lost, it becomes a request. */
export function LockedChange({
  user,
  sessionKey,
  id,
  values,
  onDone,
}: {
  user: string;
  sessionKey: string;
  id: string;
  values: SessionValues;
  onDone?: () => void;
}) {
  const t = useTranslations("lessonBook");
  const [reason, setReason] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const done = () => {
    keepTyping(user, sessionKey, null);
    drop(user, sessionKey);
    onDone?.();
  };
  return (
    <Panel title={t("locked.title")}>
      <div className="flex flex-col gap-4">
        <p>{t("locked.text")}</p>
        <Field label={t("correction.reason")}>
          <Textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            disabled={isPending || reason.trim().length < 3}
            onClick={() =>
              startTransition(async () => {
                const result = await attempt(askCorrection(id, reason, values));
                if (result === null) return;
                if ("error" in result) {
                  toast.error(t(`errors.${result.error}`));
                  return;
                }
                toast.success(t("correctionSent"));
                done();
              })
            }
          >
            {t("correction.send")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={done}
          >
            {t("locked.drop")}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
