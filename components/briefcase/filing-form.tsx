"use client";

import { type ReactNode, useId } from "react";
import { useTranslations } from "next-intl";
import {
  Check,
  CloudDownload,
  type LucideIcon,
  RotateCcw,
  Users,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { FilingOptions } from "@/lib/briefcase/types";
import { cn } from "@/lib/utils";
import type { CourseValues } from "@/lib/validation/briefcase";

const NONE = "none";

export function emptyValues(options: FilingOptions, title: string): CourseValues {
  // One subject, one class: nothing to choose.
  const [only] = options.subjects.length === 1 ? options.subjects : [];
  return {
    title,
    subjectId: only?.id ?? null,
    classIds: only?.classes.length === 1 ? [only.classes[0].id] : [],
    syllabusLessonId: null,
    shared: false,
    reuse: true,
    note: "",
  };
}

/** Title, subject, classes, lesson, and what may be done with the course. */
export function FilingForm({
  options,
  values,
  onChange,
  keep,
  onKeep,
  titleMissing,
}: {
  options: FilingOptions;
  values: CourseValues;
  onChange: (values: CourseValues) => void;
  /** Only when the course is being added: afterwards, it is in its menu. */
  keep?: boolean;
  onKeep?: (keep: boolean) => void;
  titleMissing: boolean;
}) {
  const t = useTranslations("briefcase");
  const id = useId();
  const set = (change: Partial<CourseValues>) => onChange({ ...values, ...change });
  const subject = options.subjects.find((s) => s.id === values.subjectId);
  const levels = new Set(
    subject?.classes.filter((c) => values.classIds.includes(c.id)).map((c) => c.level)
  );
  const lessons = (subject?.lessons ?? []).filter(
    (l) =>
      levels.size === 0 || levels.has(l.level) || l.id === values.syllabusLessonId
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>{t("courseTitle")}</Label>
        <Input
          id={`${id}-title`}
          value={values.title}
          maxLength={120}
          placeholder={t("titlePlaceholder")}
          aria-invalid={titleMissing}
          aria-describedby={titleMissing ? `${id}-title-error` : undefined}
          onChange={(e) => set({ title: e.target.value })}
          className="h-12"
        />
        {titleMissing && (
          <p id={`${id}-title-error`} role="alert" className="text-destructive">
            {t("titleMissing")}
          </p>
        )}
      </div>

      {options.subjects.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-subject`}>{t("subject")}</Label>
          <Select
            value={values.subjectId ?? NONE}
            onValueChange={(value) => {
              const next = options.subjects.find((s) => s.id === value);
              set({
                subjectId: next?.id ?? null,
                syllabusLessonId: null,
                classIds: values.classIds.filter((c) =>
                  next?.classes.some((k) => k.id === c)
                ),
              });
            }}
          >
            <SelectTrigger id={`${id}-subject`} className="h-12! w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("noSubject")}</SelectItem>
              {options.subjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {subject && subject.classes.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-medium">{t("classes")}</legend>
          <div className="flex flex-wrap gap-2">
            {subject.classes.map((c) => {
              const on = values.classIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    const classIds = on
                      ? values.classIds.filter((x) => x !== c.id)
                      : [...values.classIds, c.id];
                    set({ classIds, shared: values.shared && classIds.length > 0 });
                  }}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    on
                      ? "border-brand-ink bg-brand-ink text-card"
                      : "border-input bg-card hover:bg-brand-soft"
                  )}
                >
                  {on && <Check aria-hidden className="size-4" />}
                  {c.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {lessons.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-lesson`}>{t("lesson")}</Label>
          <Select
            value={values.syllabusLessonId ?? NONE}
            onValueChange={(value) =>
              set({
                syllabusLessonId: value === NONE ? null : value,
                // The lesson's own name, when the course has none yet.
                title:
                  values.title.trim() ||
                  (lessons.find((l) => l.id === value)?.title.replace(/^\d+ · /, "") ?? ""),
              })
            }
          >
            <SelectTrigger id={`${id}-lesson`} className="h-12! w-full min-w-0 *:data-[slot=select-value]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("noLesson")}</SelectItem>
              {lessons.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <ul className="divide-y rounded-2xl border bg-card shadow-sm">
        {onKeep && (
          <Choice
            icon={CloudDownload}
            chip="chip-mint"
            title={t("keep")}
            text={t("keepText")}
            checked={!!keep}
            onChange={onKeep}
          />
        )}
        <Choice
          icon={Users}
          chip="chip-periwinkle"
          title={t("share")}
          text={values.classIds.length > 0 ? t("shareText") : t("shareNeedsClass")}
          checked={values.shared}
          disabled={values.classIds.length === 0}
          onChange={(shared) => set({ shared })}
        />
        <Choice
          icon={RotateCcw}
          chip="chip-aqua"
          title={t("reuse")}
          text={t("reuseText")}
          checked={values.reuse}
          onChange={(reuse) => set({ reuse })}
        />
      </ul>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-note`}>{t("note")}</Label>
        <Textarea
          id={`${id}-note`}
          value={values.note}
          maxLength={1000}
          rows={3}
          placeholder={t("notePlaceholder")}
          onChange={(e) => set({ note: e.target.value })}
        />
        <p className="text-muted-foreground">{t("notePrivate")}</p>
      </div>
    </div>
  );
}

export function Choice({
  icon: Icon,
  chip,
  title,
  text,
  checked,
  disabled,
  onChange,
}: {
  icon: LucideIcon;
  chip: string;
  title: ReactNode;
  text: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <li className="flex items-center gap-3 p-4">
      <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}>
        <Icon className="size-5" />
      </span>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-bold">{title}</span>
        <span id={`${id}-text`} className="block text-muted-foreground">
          {text}
        </span>
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-text`}
        onCheckedChange={onChange}
      />
    </li>
  );
}
