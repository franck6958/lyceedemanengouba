"use client";

import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  ChevronDown,
  Copy,
  Lock,
  MessageSquareWarning,
  Signature,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import {
  LESSON_KINDS,
  LESSON_STEPS,
  type LessonKind,
  type SessionContent,
} from "@/lib/lesson-session";
import { cn } from "@/lib/utils";
import { sessionSchema } from "@/lib/validation/lesson-book";
import { deleteSession, requestCorrection, saveSession } from "../actions";

const NONE = "none";
const subscribe = () => () => {};

type Values = {
  classId: string;
  subjectId: string;
  date: string;
  startTime: string;
  endTime: string;
  sequenceId: string | null;
  content: SessionContent;
};
type TextField = Exclude<keyof SessionContent, "kind" | "steps" | "dueDate">;

/**
 * The form of a session. A stamped one is locked: the same form then writes a
 * correction, which the discipline office has to accept.
 */
export function SessionForm({
  session,
  returned,
  initial,
  pairs,
  sequences,
  nextDate,
}: {
  /** Null to write a new one. */
  session: {
    id: string;
    version: number;
    status: "draft" | "signed" | "visaed";
    correcting: boolean;
  } | null;
  /** Why it was sent back. */
  returned: string | null;
  initial: Values;
  pairs: {
    classId: string;
    className: string;
    subjectId: string;
    subject: string;
  }[];
  sequences: Record<string, { id: string; name: string }[]>;
  /** The next time the class has this subject. */
  nextDate: string | null;
}) {
  const t = useTranslations("lessonBook");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  // Text typed before the page is ready would be lost on a slow phone.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [values, setValues] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState("");
  const stamped = session?.status === "visaed";
  const locked = stamped && !correcting;
  const { content } = values;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (change: Partial<Values>) => {
    setValues((now) => ({ ...now, ...change }));
    setDirty(true);
    setErrors([]);
  };
  const write = (change: Partial<SessionContent>) =>
    set({ content: { ...content, ...change } });

  const fail = (error: keyof IntlErrors): void => {
    toast.error(t(`errors.${error}`));
  };

  const save = (sign: boolean) => {
    const input = {
      ...values,
      id: session?.id ?? null,
      version: session?.version ?? 0,
      sign,
    };
    const parsed = sessionSchema.safeParse(input);
    if (!parsed.success) {
      const wrong = parsed.error.issues.map((i) => String(i.path.at(-1)));
      setErrors(wrong);
      toast.error(t("errors.invalid"));
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>("#session_form [aria-invalid=true]")
          ?.focus(),
      );
      return;
    }
    startTransition(async () => {
      try {
        const result = await saveSession(input);
        if ("error" in result) return fail(result.error);
        setDirty(false);
        toast.success(t(sign ? "signed" : "draftSaved"));
        if (sign) router.push(`/lesson-book?date=${values.date}`);
        else router.replace(`/lesson-book/${result.id}`);
      } catch {
        // No network: the text stays on the screen.
        toast.error(t("errors.network"));
      }
    });
  };

  const sendCorrection = () => {
    if (!reason.trim()) {
      setErrors(["reason"]);
      document.getElementById("session_reason")?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const result = await requestCorrection({
          id: session!.id,
          version: session!.version,
          reason,
          content,
        });
        if ("error" in result) return fail(result.error);
        setDirty(false);
        toast.success(t("correctionSent"));
        router.refresh();
      } catch {
        toast.error(t("errors.network"));
      }
    });
  };

  const remove = async () => {
    const agreed = await confirm({
      icon: Trash2,
      destructive: true,
      title: t("deleteTitle"),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await deleteSession(session!.id);
      if ("error" in result) return fail(result.error);
      setDirty(false);
      toast.success(t("deleted"));
      router.push(`/lesson-book?date=${values.date}`);
    });
  };

  const area = (field: TextField, { max = 1000 }: { max?: number } = {}) => (
    <Field
      id={`session_${field}`}
      label={t(`fields.${field}`)}
      error={errors.includes(field) ? tCommon("requiredField") : null}
    >
      {field === "title" ? (
        <Input
          id={`session_${field}`}
          maxLength={150}
          value={content.title ?? ""}
          onChange={(e) => write({ title: e.target.value })}
        />
      ) : (
        <Textarea
          id={`session_${field}`}
          maxLength={max}
          className="max-h-72"
          aria-invalid={errors.includes(field)}
          value={content[field] ?? ""}
          onChange={(e) => write({ [field]: e.target.value })}
        />
      )}
    </Field>
  );

  const sequenceOptions = sequences[values.classId] ?? [];
  const pairKey = values.classId && `${values.classId}:${values.subjectId}`;

  return (
    <div id="session_form" className="flex flex-col gap-4">
      {returned !== null && (
        <Notice icon={<MessageSquareWarning />} title={t("returnedBy")}>
          {returned}
        </Notice>
      )}
      {stamped && (
        <Notice
          icon={<Lock />}
          title={t(
            session.correcting
              ? "correctionWaiting"
              : correcting
                ? "correctingTitle"
                : "lockedTitle",
          )}
        >
          {t(session.correcting ? "correctionWaitingText" : "lockedText")}
          {!session.correcting && !correcting && (
            <Button
              variant="outline"
              className="mt-3 flex"
              onClick={() => setCorrecting(true)}
            >
              {t("askCorrection")}
            </Button>
          )}
        </Notice>
      )}

      <fieldset
        disabled={!ready || locked || isPending}
        className="flex min-w-0 flex-col gap-4"
      >
        {!stamped && (
          <Section title={t("parts.identification")} open>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="session_pair"
                label={t("classSubject")}
                error={
                  errors.includes("classId") ? tCommon("requiredField") : null
                }
              >
                <Select
                  value={pairKey}
                  onValueChange={(key) => {
                    const [classId, subjectId] = key.split(":");
                    set({
                      classId,
                      subjectId,
                      ...(classId === values.classId
                        ? {}
                        : { sequenceId: null }),
                    });
                  }}
                >
                  <SelectTrigger
                    id="session_pair"
                    className="w-full"
                    aria-invalid={errors.includes("classId")}
                  >
                    <SelectValue placeholder={t("choose")} />
                  </SelectTrigger>
                  <SelectContent>
                    {pairs.map((p) => (
                      <SelectItem
                        key={`${p.classId}:${p.subjectId}`}
                        value={`${p.classId}:${p.subjectId}`}
                      >
                        {p.className} · {p.subject}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="session_date" label={t("date")}>
                <Input
                  id="session_date"
                  type="date"
                  aria-invalid={errors.includes("date")}
                  value={values.date}
                  onChange={(e) => set({ date: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                {(["startTime", "endTime"] as const).map((f) => (
                  <Field
                    key={f}
                    id={`session_${f}`}
                    label={t(f)}
                    error={errors.includes(f) ? t("errors.hours") : null}
                  >
                    <Input
                      id={`session_${f}`}
                      type="time"
                      aria-invalid={errors.includes(f)}
                      value={values[f]}
                      onChange={(e) => set({ [f]: e.target.value })}
                    />
                  </Field>
                ))}
              </div>
            </div>
          </Section>
        )}

        <Section title={t("parts.reference")} open>
          <div className="grid gap-4 sm:grid-cols-2">
            {!stamped && (
              <Field id="session_sequence" label={t("sequence")}>
                <Select
                  value={values.sequenceId ?? NONE}
                  onValueChange={(v) =>
                    set({ sequenceId: v === NONE ? null : v })
                  }
                >
                  <SelectTrigger id="session_sequence" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("noSequence")}</SelectItem>
                    {sequenceOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field id="session_kind" label={t("kind")}>
              <Select
                value={content.kind}
                disabled={locked}
                onValueChange={(v) => write({ kind: v as LessonKind })}
              >
                <SelectTrigger id="session_kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LESSON_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {t(`kinds.${k}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="sm:col-span-2">{area("title")}</div>
          </div>
        </Section>

        <Section title={t("parts.content")} open>
          {area("lesson", { max: 2000 })}
        </Section>

        <Section title={t("parts.homework")} open>
          {area("homework")}
          {content.homework?.trim() && (
            <Field
              id="session_dueDate"
              label={t("fields.dueDate")}
              error={errors.includes("dueDate") ? t("dueError") : null}
            >
              <Input
                id="session_dueDate"
                type="date"
                min={values.date}
                aria-invalid={errors.includes("dueDate")}
                value={content.dueDate ?? ""}
                onChange={(e) => write({ dueDate: e.target.value || null })}
              />
              {nextDate && nextDate !== content.dueDate && !locked && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="self-start max-sm:min-h-11"
                  onClick={() => write({ dueDate: nextDate })}
                >
                  {t("nextSession", {
                    date: format.dateTime(new Date(nextDate), {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      timeZone: "UTC",
                    }),
                  })}
                </Button>
              )}
            </Field>
          )}
        </Section>

        <h2 className="mt-2 text-sm font-semibold text-muted-foreground">
          {t("goFurther")}
        </h2>
        <Section
          title={t("parts.steps")}
          open={Object.keys(initial.content.steps).length > 0}
        >
          {LESSON_STEPS.map((step) => (
            <Field
              key={step}
              id={`session_step_${step}`}
              label={t(`steps.${step}`)}
            >
              <Textarea
                id={`session_step_${step}`}
                maxLength={2000}
                className="max-h-72"
                value={content.steps[step] ?? ""}
                onChange={(e) =>
                  write({ steps: { ...content.steps, [step]: e.target.value } })
                }
              />
            </Field>
          ))}
        </Section>
        <Section
          title={t("parts.skill")}
          open={
            !!(
              initial.content.context ||
              initial.content.expectedAction ||
              initial.content.resources
            )
          }
        >
          {area("context")}
          {area("expectedAction")}
          {area("resources")}
        </Section>
        <Section
          title={t("parts.materials")}
          open={!!initial.content.materials}
        >
          {area("materials")}
        </Section>
        <Section
          title={t("parts.follow")}
          open={!!(initial.content.observations || initial.content.remediation)}
        >
          <p className="text-sm text-muted-foreground">{t("staffOnly")}</p>
          {area("observations")}
          {area("remediation")}
        </Section>
      </fieldset>

      {correcting && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <Field
            id="session_reason"
            label={t("reason")}
            error={errors.includes("reason") ? tCommon("requiredField") : null}
          >
            <Textarea
              id="session_reason"
              maxLength={500}
              aria-invalid={errors.includes("reason")}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrors([]);
              }}
            />
          </Field>
        </section>
      )}

      {/* Within reach of the thumb while the form scrolls. */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 max-sm:p-2",
          locked ? "shadow-sm" : "sticky bottom-20 z-10 shadow-lg md:bottom-4",
        )}
      >
        {correcting ? (
          <>
            <Button
              className="max-sm:w-full"
              disabled={isPending}
              onClick={sendCorrection}
            >
              {t("sendCorrection")}
            </Button>
            <Button
              variant="ghost"
              className="max-sm:w-full"
              disabled={isPending}
              onClick={() => {
                setValues(initial);
                setCorrecting(false);
                setDirty(false);
                setErrors([]);
              }}
            >
              {tCommon("cancel")}
            </Button>
          </>
        ) : (
          <>
            {!stamped && (
              <Button
                className="max-sm:flex-1 max-sm:px-2"
                disabled={isPending}
                onClick={() => save(true)}
              >
                <Signature />
                {t(session?.status === "signed" ? "signAgain" : "sign")}
              </Button>
            )}
            {session?.status !== "signed" && !stamped && (
              <Button
                variant="outline"
                className="max-sm:flex-1 max-sm:px-2"
                disabled={isPending}
                onClick={() => save(false)}
              >
                {t("keepDraft")}
              </Button>
            )}
            {session && (
              <Button asChild variant="ghost" className="sm:ml-auto">
                <Link href={`/lesson-book/new?copy=${session.id}`}>
                  <Copy />
                  {t("duplicate")}
                </Link>
              </Button>
            )}
            {session?.status === "draft" && (
              <Button
                size="icon"
                variant="ghost"
                disabled={isPending}
                aria-label={tCommon("delete")}
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={remove}
              >
                <Trash2 />
              </Button>
            )}
          </>
        )}
      </div>
      {!stamped && (
        <p className="text-sm text-muted-foreground">{t("signHelp")}</p>
      )}
    </div>
  );
}

type IntlErrors = Record<
  Extract<
    Awaited<ReturnType<typeof saveSession | typeof requestCorrection>>,
    { error: string }
  >["error"],
  string
>;

function Notice({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-warning">
      {icon}
      <div className="min-w-0 wrap-anywhere">
        <p className="font-bold">{title}</p>
        {children}
      </div>
    </div>
  );
}

function Section({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group rounded-2xl border bg-card shadow-sm">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-4 px-5 pb-5">{children}</div>
    </details>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
