"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, LoaderCircle, Lock, Save } from "lucide-react";
import { toast } from "sonner";
import { saveExam } from "@/app/[locale]/(dashboard)/briefcase/exams/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import type { ExamOptions } from "@/lib/briefcase/types";
import type { ExamValues } from "@/lib/validation/briefcase";
import { examHref } from "./exams-home";
import { ScreenFrame } from "./ui";
import { useExamError } from "./use-exam-error";

const NONE = "none";
const keyOf = (o: { classId: string; subjectId: string }) => `${o.classId}/${o.subjectId}`;

/** Which evaluation, for which class, on which day. Its pages come next. */
export function ExamForm({
  id,
  options,
  initial,
  today,
  sent = false,
}: {
  /** Null for a new one. */
  id: string | null;
  options: ExamOptions;
  initial: ExamValues | null;
  today: string;
  /** Only the title still changes. */
  sent?: boolean;
}) {
  const t = useTranslations("exams");
  const errorText = useExamError();
  const router = useRouter();
  const fieldId = useId();
  const [target, setTarget] = useState(
    initial ? keyOf(initial) : options.length === 1 ? keyOf(options[0]) : ""
  );
  const [sequenceId, setSequenceId] = useState<string | null>(
    initial ? (initial.sequenceId ?? NONE) : null
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [heldOn, setHeldOn] = useState(initial?.heldOn ?? today);
  const [tried, setTried] = useState(false);
  const [isPending, startTransition] = useTransition();
  const option = options.find((o) => keyOf(o) === target);
  const sequences = option?.sequences ?? [];
  // Another section has other evaluations.
  const sequence =
    sequenceId === NONE || sequences.some((s) => s.id === sequenceId) ? sequenceId : null;
  const missing = {
    target: !option,
    sequence: !!option && sequence === null,
    title: !title.trim(),
    heldOn: !heldOn,
  };

  const save = () => {
    setTried(true);
    if (!option || Object.values(missing).some(Boolean)) return;
    startTransition(async () => {
      const result = await saveExam(id, {
        classId: option.classId,
        subjectId: option.subjectId,
        sequenceId: sequence === NONE ? null : sequence,
        title,
        heldOn,
      }).catch(() => ({ error: navigator.onLine ? ("failed" as const) : ("offline" as const) }));
      if ("error" in result) toast.error(errorText(result.error));
      else router.replace(examHref(result.id));
    });
  };
  const problem = (field: keyof typeof missing) =>
    tried && missing[field] ? (
      <p id={`${fieldId}-${field}-error`} role="alert" className="text-destructive">
        {t(`required.${field}`)}
      </p>
    ) : null;
  const wrong = (field: keyof typeof missing) => ({
    "aria-invalid": tried && missing[field],
    "aria-describedby": tried && missing[field] ? `${fieldId}-${field}-error` : undefined,
  });

  return (
    <ScreenFrame
      title={id ? t("edit") : t("add")}
      back={id ? examHref(id) : "/briefcase/exams"}
      footer={
        <Button type="button" size="lg" className="w-full" disabled={isPending} onClick={save}>
          {isPending ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : id ? (
            <Save aria-hidden />
          ) : (
            <ArrowRight aria-hidden />
          )}
          {id ? t("save") : t("continue")}
        </Button>
      }
    >
      {sent && <p className="rounded-2xl bg-brand-soft px-4 py-3">{t("sentLocked")}</p>}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${fieldId}-target`}>{t("class")}</Label>
        <Select value={target} onValueChange={setTarget} disabled={sent}>
          <SelectTrigger id={`${fieldId}-target`} className="h-12! w-full" {...wrong("target")}>
            <SelectValue placeholder={t("chooseClass")} />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={keyOf(o)} value={keyOf(o)}>
                {o.className} · {o.subject}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {problem("target")}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${fieldId}-sequence`}>{t("evaluation")}</Label>
        <Select
          value={sequence ?? ""}
          disabled={!option || sent}
          onValueChange={(value) => {
            // The name of the evaluation, unless the teacher wrote one.
            const old = sequences.find((s) => s.id === sequence)?.name ?? "";
            if (!title.trim() || title === old) {
              setTitle(sequences.find((s) => s.id === value)?.name ?? "");
            }
            setSequenceId(value);
          }}
        >
          <SelectTrigger id={`${fieldId}-sequence`} className="h-12! w-full" {...wrong("sequence")}>
            <SelectValue placeholder={t("chooseEvaluation")} />
          </SelectTrigger>
          <SelectContent>
            {sequences.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
            <SelectItem value={NONE}>{t("noEvaluation")}</SelectItem>
          </SelectContent>
        </Select>
        {problem("sequence") ?? (
          <p className="text-muted-foreground">
            {sequence === NONE ? t("noEvaluationHint") : t("evaluationHint")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${fieldId}-title`}>{t("title")}</Label>
        <Input
          id={`${fieldId}-title`}
          value={title}
          maxLength={120}
          placeholder={t("titlePlaceholder")}
          onChange={(e) => setTitle(e.target.value)}
          className="h-12"
          {...wrong("title")}
        />
        {problem("title")}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${fieldId}-day`}>{t("day")}</Label>
        <Input
          id={`${fieldId}-day`}
          type="date"
          value={heldOn}
          disabled={sent}
          onChange={(e) => setHeldOn(e.target.value)}
          className="h-12"
          {...wrong("heldOn")}
        />
        {problem("heldOn")}
      </div>

      <p className="flex items-start gap-3 text-muted-foreground">
        <Lock aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        {t("hiddenText")}
      </p>
    </ScreenFrame>
  );
}
