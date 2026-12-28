"use client";

import { useId, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  BadgeCheck,
  ClipboardCheck,
  FileText,
  LoaderCircle,
  Save,
  Send,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { sendExamToParents } from "@/app/[locale]/(dashboard)/briefcase/exams/actions";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import type { ExamDetail } from "@/lib/briefcase/types";
import { examHref } from "./exams-home";
import { Choice } from "./filing-form";
import { ScreenFrame } from "./ui";
import { useExamError } from "./use-exam-error";

/** What the parents will receive, before anything leaves. */
export function ExamSending({ exam }: { exam: ExamDetail }) {
  const t = useTranslations("exams");
  const tBriefcase = useTranslations("briefcase");
  const format = useFormatter();
  const errorText = useExamError();
  const confirm = useConfirm();
  const router = useRouter();
  const id = useId();
  const [values, setValues] = useState(exam.sending);
  const [isPending, startTransition] = useTransition();
  const sent = exam.state === "sent";
  const correction = exam.parts.correction + exam.parts.marking;
  // A part that is not there cannot be sent, whatever the switch says.
  const on = {
    paper: values.sendPaper && exam.parts.paper > 0,
    correction: values.sendCorrection && correction > 0,
    grades: values.sendGrades && exam.graded,
  };
  const nothing = !on.paper && !on.correction && !on.grades;
  const missing = exam.pupils - exam.grades;

  const submit = async () => {
    if (!sent) {
      const agreed = await confirm({
        title: t("confirmTitle", { count: exam.reachable }),
        description:
          on.grades && missing > 0
            ? t("confirmMissing", { count: missing })
            : t("confirmText", { class: exam.className }),
        confirmLabel: t("confirm"),
      });
      if (!agreed) return;
    }
    startTransition(async () => {
      const result = await sendExamToParents(exam.id, values).catch(() => ({
        error: navigator.onLine ? ("failed" as const) : ("offline" as const),
      }));
      if ("error" in result) toast.error(errorText(result.error));
      else {
        toast.success(result.first ? t("sentTo", { count: exam.reachable }) : t("saved"));
        router.push(sent ? examHref(exam.id) : "/briefcase/exams");
      }
    });
  };

  return (
    <ScreenFrame
      title={sent ? t("changeSending") : t("send")}
      back={examHref(exam.id)}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={isPending || nothing || (!sent && exam.reachable === 0)}
            onClick={() => void submit()}
          >
            {isPending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : sent ? (
              <Save aria-hidden />
            ) : (
              <Send aria-hidden />
            )}
            {sent ? t("save") : t("sendTo", { count: exam.reachable })}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {nothing
              ? t("errors.nothing_to_send")
              : !sent && exam.reachable === 0
                ? t("errors.no_parent")
                : sent
                  ? t("changeQuiet")
                  : t("willSee")}
          </p>
        </div>
      }
    >
      <section className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl chip-lavender">
          <ClipboardCheck className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-bold wrap-anywhere">
            {exam.title}, {exam.subject}
          </p>
          <p className="text-muted-foreground">
            {[
              exam.className,
              t("pupils", { count: exam.pupils }),
              ...(exam.average === null
                ? []
                : [t("average", { value: format.number(exam.average, { maximumFractionDigits: 2 }) })]),
            ].join(" · ")}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold tracking-tight">{t("receive")}</h2>
        <ul className="divide-y rounded-2xl border bg-card shadow-sm">
          <Choice
            icon={FileText}
            chip="chip-lavender"
            title={t("thePaper")}
            text={tBriefcase("pages", { count: exam.parts.paper })}
            checked={on.paper}
            disabled={exam.parts.paper === 0}
            onChange={(sendPaper) => setValues({ ...values, sendPaper })}
          />
          <Choice
            icon={BadgeCheck}
            chip="chip-mint"
            title={t("theCorrection")}
            text={tBriefcase("pages", { count: correction })}
            checked={on.correction}
            disabled={correction === 0}
            onChange={(sendCorrection) => setValues({ ...values, sendCorrection })}
          />
          <Choice
            icon={TrendingUp}
            chip="chip-aqua"
            title={t("theGrade")}
            text={exam.graded ? t("theGradeText") : t("noEvaluationHint")}
            checked={on.grades}
            disabled={!exam.graded}
            onChange={(sendGrades) => setValues({ ...values, sendGrades })}
          />
        </ul>
        {on.grades && missing > 0 && (
          <p className="rounded-2xl bg-warning/10 px-4 py-3">
            {t("gradesMissing", { count: missing })}{" "}
            <Link href="/grades" className="font-semibold text-brand-ink underline">
              {t("enterGrades")}
            </Link>
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{t("advice")}</Label>
        <Textarea
          id={id}
          value={values.advice}
          maxLength={1000}
          rows={4}
          placeholder={t("advicePlaceholder")}
          onChange={(e) => setValues({ ...values, advice: e.target.value })}
          className="bg-card"
        />
      </div>
      <p className="flex items-center gap-3 text-muted-foreground">
        <ShieldCheck aria-hidden className="size-5 shrink-0 text-success" />
        {t("onlyTheirs")}
      </p>
      {!sent && exam.pupils > exam.reachable && (
        <p className="text-muted-foreground">
          {t("withoutAccount", { count: exam.pupils - exam.reachable })}
        </p>
      )}
    </ScreenFrame>
  );
}
