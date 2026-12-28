"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Bookmark,
  CircleCheck,
  CloudOff,
  LoaderCircle,
  Minus,
  Pencil,
  Plus,
  Signature,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { ScreenFrame } from "@/components/briefcase/ui";
import { Field, Select } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ClassState, saveState } from "@/lib/briefcase/class-device";
import {
  chooseLesson,
  type ClassLesson,
  countRoll,
  fillSession,
  nextTime,
  type RollEntry,
} from "@/lib/briefcase/class-rules";
import { savePage } from "@/lib/briefcase/device";
import {
  drop,
  flush,
  keepTyping,
  queue,
  readTyping,
  send,
} from "@/lib/lesson-book/device";
import type { FormData } from "@/lib/lesson-book/types";
import {
  type SessionPayload,
  type SessionValues,
  sessionValuesSchema,
} from "@/lib/validation/lesson-book";
import { useBook } from "./start";

type Props = {
  user: string;
  lesson: ClassLesson;
  state: ClassState | undefined;
  /** Null until it is taken. */
  roll: RollEntry[] | null;
  onBack: () => void;
  onLeave?: () => void;
};

/** The end of the lesson: the book is filled in, the teacher checks and signs. */
export function Finish(props: Props) {
  const t = useTranslations("classroom");
  const { lesson, state, user, onBack } = props;
  const book = useBook(user, lesson, state);
  if (!lesson.form) {
    return (
      <ScreenFrame title={t("endTitle")} back="/briefcase" onBack={onBack}>
        <p>{t("notYourClass")}</p>
      </ScreenFrame>
    );
  }
  if (book !== "ready") return <Done {...props} book={book} />;
  return <Sign {...props} form={lesson.form} />;
}

function Sign({
  user,
  lesson,
  form,
  state,
  roll,
  onBack,
}: Props & { form: FormData }) {
  const t = useTranslations("classroom");
  const tBook = useTranslations("lessonBook");
  const [isPending, startTransition] = useTransition();
  const { course } = lesson;
  const { options } = form;
  const lessonOf = (id: string | null) =>
    options.lessons.find((l) => l.id === id) ?? null;

  const [start] = useState(() => {
    const typing = readTyping(user, form.key);
    const base = typing?.values ?? form.values;
    // A lesson book already started keeps its own lesson of the programme.
    const linked =
      typing || form.noteId ? null : lessonOf(course?.syllabusLessonId ?? null);
    const about = linked ?? lessonOf(base.syllabusLessonId);
    const { from, to } = state ?? {};
    const done =
      course && (course.pages === 0 || from !== undefined)
        ? from === undefined || to === undefined
          ? t("done.whole", { title: course.title })
          : from === to
            ? t("done.page", { title: course.title, page: from })
            : t("done.pages", { title: course.title, from, to })
        : (about?.title ?? "");
    return {
      done,
      clientId: typing?.clientId ?? state?.clientId ?? crypto.randomUUID(),
      baseVersion: typing?.baseVersion ?? form.version,
      values: fillSession(base, {
        done,
        before: state?.auto,
        roll: roll && countRoll(roll),
        lesson: linked,
      }),
    };
  });
  const [values, setValues] = useState(start.values);
  const [editing, setEditing] = useState(!start.values.lesson);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const read = state?.to ?? course?.page ?? 1;
  // One more than the pages: the course is finished.
  const [next, setNext] = useState(() => {
    if (!course) return 1;
    // Nothing was shown: it starts again from the same page.
    if (state?.to === undefined) return course.page;
    const { page, finished } = nextTime(read, course.pages);
    return finished ? course.pages + 1 : page;
  });

  useEffect(() => {
    // Read again after a reload, so that this very text can still be replaced.
    saveState(user, lesson, { auto: start.done, clientId: start.clientId });
  }, [user, lesson, start]);

  const change = (values: SessionValues) => {
    setValues(values);
    setErrors({});
    keepTyping(user, form.key, {
      clientId: start.clientId,
      baseVersion: start.baseVersion,
      values,
      at: new Date().toISOString(),
    });
  };
  const patch = (part: Partial<SessionValues>) => change({ ...values, ...part });

  const check = () => {
    const found: Record<string, string> = {};
    for (const issue of sessionValuesSchema.safeParse(values).error?.issues ?? []) {
      const key = String(issue.path[0]);
      found[key] ??= tBook.has(`errors.${key}`)
        ? tBook(`errors.${key}`)
        : tBook("errors.field");
    }
    if (!values.lesson.trim()) found.lesson = tBook("errors.lesson");
    setErrors(found);
    const keys = Object.keys(found);
    if (keys.some((k) => k !== "dueDate" && k !== "homework")) setEditing(true);
    return keys.length === 0;
  };

  const sign = () => {
    if (!check()) return;
    startTransition(async () => {
      const payload: SessionPayload = {
        id: form.noteId,
        clientId: start.clientId,
        mutationId: crypto.randomUUID(),
        baseVersion: start.baseVersion,
        action: "sign",
        deviceAt: navigator.onLine ? null : new Date().toISOString(),
        values,
      };
      const result = await send(user, payload);
      if ("ok" in result) {
        drop(user, form.key);
      } else if (
        ["offline", "signed_out", "conflict", "locked"].includes(result.error)
      ) {
        // Kept with the others: the lesson book asks what to do when it must.
        const kept = queue(user, {
          key: form.key,
          label: `${lesson.className}, ${lesson.subject}, ${values.date} ${values.startTime}`,
          payload,
        });
        if (!kept) {
          toast.error(tBook("errors.deviceFull"));
          return;
        }
        if (result.error === "conflict" || result.error === "locked") {
          await flush(user);
        }
      } else {
        toast.error(tBook(`errors.${result.error}`));
        return;
      }
      keepTyping(user, form.key, null);
      if (course && course.pages > 0) {
        const finished = next > course.pages;
        void savePage(user, {
          courseId: course.id,
          classId: lesson.classId,
          page: finished ? course.pages : next,
          finished,
        });
      }
      saveState(user, lesson, { signed: true });
    });
  };

  const lines: [string, ReactNode][] = [
    [
      t("session"),
      t("sessionText", {
        class: lesson.className,
        subject: lesson.subject,
        start: values.startTime,
        end: values.endTime,
      }),
    ],
    [
      tBook("fields.syllabusLessonId"),
      values.syllabusLessonId
        ? [
            `${lessonOf(values.syllabusLessonId)?.number ?? ""} · ${lessonOf(values.syllabusLessonId)?.title ?? ""}`,
            values.completed && tBook("fields.completed"),
          ]
            .filter(Boolean)
            .join(" · ")
        : t(options.lessons.length ? "noLessonChosen" : "noProgramme"),
    ],
    [tBook("fields.lesson"), values.lesson || "—"],
    [
      tBook("fields.enrolledCount"),
      values.absentCount === null
        ? t("countNoRoll", { enrolled: values.enrolledCount ?? 0 })
        : t(roll ? "countRoll" : "count", {
            enrolled: values.enrolledCount ?? 0,
            absent: values.absentCount,
          }),
    ],
  ];
  const number = (key: "enrolledCount" | "absentCount") => (
    <Field label={tBook(`fields.${key}`)} error={errors[key]}>
      <Input
        name={key}
        type="number"
        inputMode="numeric"
        min={0}
        max={500}
        value={values[key] ?? ""}
        aria-invalid={!!errors[key]}
        onChange={(e) =>
          patch({ [key]: e.target.value === "" ? null : Math.trunc(+e.target.value) })
        }
      />
    </Field>
  );

  return (
    <ScreenFrame
      title={t("endTitle")}
      back="/briefcase"
      onBack={onBack}
      footer={
        <Button type="button" size="lg" className="w-full" disabled={isPending} onClick={sign}>
          {isPending ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Signature aria-hidden />
          )}
          {t("sign")}
        </Button>
      }
    >
      <p className="flex items-center gap-3 rounded-2xl bg-brand-soft px-4 py-3.5">
        <Sparkles aria-hidden className="size-6 shrink-0 text-brand-ink" />
        <span>
          {start.values.lesson ? (
            <>
              <strong className="block">{t("filled")}</strong>
              {t("filledText")}
            </>
          ) : (
            t("toFill")
          )}
        </span>
      </p>

      {editing ? (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
          <Field
            label={tBook("fields.syllabusLessonId")}
            hint={options.lessons.length === 0 ? tBook("noSyllabus") : undefined}
          >
            <Select
              name="syllabusLessonId"
              value={values.syllabusLessonId ?? ""}
              disabled={options.lessons.length === 0}
              onChange={(e) =>
                change(
                  chooseLesson(
                    values,
                    lessonOf(values.syllabusLessonId),
                    lessonOf(e.target.value)
                  )
                )
              }
            >
              <option value="">{tBook("noLesson")}</option>
              {options.lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.number} · {l.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tBook("fields.lesson")} error={errors.lesson}>
            <Textarea
              name="lesson"
              rows={4}
              value={values.lesson}
              placeholder={tBook("lessonPlaceholder")}
              aria-invalid={!!errors.lesson}
              onChange={(e) => patch({ lesson: e.target.value })}
            />
          </Field>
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
                onChange={(e) => patch({ completed: e.target.checked })}
              />
              <span className="font-semibold">{tBook("fields.completed")}</span>
            </label>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border bg-card shadow-sm">
          <dl className="divide-y">
            {lines.map(([label, text]) => (
              <div key={label} className="px-4 py-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium whitespace-pre-line wrap-anywhere">{text}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t p-2">
            <Button type="button" variant="ghost" className="min-h-11 w-full" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              {t("correct")}
            </Button>
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <Field label={tBook("fields.homework")} error={errors.homework}>
          <Input
            name="homework"
            value={values.homework}
            placeholder={t("homeworkPlaceholder")}
            onChange={(e) =>
              patch({
                homework: e.target.value,
                dueDate: !e.target.value
                  ? ""
                  : values.dueDate ||
                    (options.nextDates.find((d) => d > values.date) ?? ""),
              })
            }
          />
        </Field>
        {values.homework && (
          <Field label={tBook("fields.dueDate")} error={errors.dueDate}>
            <Input
              name="dueDate"
              type="date"
              min={values.date}
              value={values.dueDate}
              aria-invalid={!!errors.dueDate}
              onChange={(e) => patch({ dueDate: e.target.value })}
            />
          </Field>
        )}
      </div>

      {course && course.pages > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm">
          <span aria-hidden className="chip-aqua grid size-11 shrink-0 place-items-center rounded-xl">
            <Bookmark className="size-5" />
          </span>
          <p className="min-w-0 flex-1" role="status">
            <span className="block font-bold">
              {next > course.pages ? t("courseOver") : t("nextTime", { page: next })}
            </span>
            <span className="block text-muted-foreground">
              {t(next > course.pages ? "courseOverText" : "remembered")}
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            disabled={next <= 1}
            aria-label={t("nextBefore")}
            onClick={() => setNext(next - 1)}
          >
            <Minus aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            disabled={next > course.pages}
            aria-label={t("nextAfter")}
            onClick={() => setNext(next + 1)}
          >
            <Plus aria-hidden />
          </Button>
        </div>
      )}
    </ScreenFrame>
  );
}

const ENDS = {
  signed: { icon: CircleCheck, look: "bg-[#0b6e61]" },
  kept: { icon: CloudOff, look: "bg-[#92400e]" },
  check: { icon: TriangleAlert, look: "bg-[#92400e]" },
} as const;

function Done({
  lesson,
  book,
  onBack,
  onLeave,
}: Props & { book: keyof typeof ENDS }) {
  const t = useTranslations("classroom");
  const locale = useLocale();
  const { icon: Icon, look } = ENDS[book];
  return (
    <ScreenFrame
      title={t("endTitle")}
      back="/briefcase"
      onBack={onBack}
      footer={
        onLeave ? (
          <Button type="button" size="lg" className="w-full" onClick={onLeave}>
            {t("backHome")}
          </Button>
        ) : (
          <Button asChild size="lg" className="w-full">
            {/* A full load: the network may have left. */}
            <a href={`/${locale}/briefcase`}>{t("backHome")}</a>
          </Button>
        )
      }
    >
      <section
        role="status"
        className={`flex flex-col items-center gap-2 rounded-3xl px-5 py-8 text-center text-white ${look}`}
      >
        <Icon aria-hidden className="size-12" />
        <h2 className="text-xl font-bold">{t(`endCard.${book}`)}</h2>
        <p>{t(`endCard.${book}Text`)}</p>
        <p className="font-medium">
          {t("sessionText", {
            class: lesson.className,
            subject: lesson.subject,
            start: lesson.startTime,
            end: lesson.endTime,
          })}
        </p>
      </section>
      <Button asChild variant="outline" size="lg">
        <a href={`/${locale}/lesson-book?date=${lesson.date}`}>{t("seeBook")}</a>
      </Button>
    </ScreenFrame>
  );
}
