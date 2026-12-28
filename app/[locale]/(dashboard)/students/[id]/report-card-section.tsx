"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Download, RefreshCw } from "lucide-react";
import { useCouncilDecisions } from "@/components/council-decisions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useAttempt } from "@/components/use-attempt";
import { REMARK_MAX_LENGTH, type RemarkLang } from "@/lib/council-messages";
import type { RemarkResults } from "@/lib/council-remark";
import {
  CONDUCT_FIELDS,
  COUNCIL_FIELDS,
  YEAR_DECISIONS,
  type ConductField,
  type CouncilField,
  type YearDecision,
} from "@/lib/report-card-fields";
import { cn } from "@/lib/utils";
import { saveRemark } from "../../grades/actions";
import { Panel, PanelEmpty } from "./panel";
import { periodName } from "@/lib/names";

type TermOption = { id: string; name: string };

/** The select needs a value for "no decision yet". */
const NO_DECISION = "none";

export type TermRecord = {
  remark: string;
  decision: YearDecision | null;
  council: Record<CouncilField, boolean | null>;
  conduct: Record<ConductField, number | null>;
};

function toForm(record: TermRecord | undefined) {
  return {
    remark: record?.remark ?? "",
    /** The user chose to keep their own text: don't ask again. */
    keepRemark: false,
    decision: record?.decision ?? null,
    // Until the council has met, its boxes stay blank on the report card.
    councilHeld: COUNCIL_FIELDS.some((f) => (record?.council[f] ?? null) !== null),
    council: Object.fromEntries(
      COUNCIL_FIELDS.map((f) => [f, record?.council[f] ?? false])
    ) as Record<CouncilField, boolean>,
    conduct: Object.fromEntries(
      CONDUCT_FIELDS.map((f) => [f, record?.conduct[f]?.toString() ?? ""])
    ) as Record<ConductField, string>,
  };
}

type Form = ReturnType<typeof toForm>;

const NO_RESULTS: RemarkResults = {
  average: null,
  strongest: null,
  weakest: null,
};

export function ReportCardSection({
  studentId,
  terms,
  recordsByTerm,
  resultsByTerm,
  remarkLang,
  canManageRemark,
  canManageCouncil,
}: {
  studentId: string;
  terms: TermOption[];
  recordsByTerm: Record<string, TermRecord>;
  resultsByTerm: Record<string, RemarkResults>;
  /** Language the report card is printed in. */
  remarkLang: RemarkLang;
  canManageRemark: boolean;
  canManageCouncil: boolean;
}) {
  const t = useTranslations("reportCard");
  const locale = useLocale();
  const [termId, setTermId] = useState(terms[0]?.id ?? "");
  // What is typed for a term is kept while looking at another one.
  const [drafts, setDrafts] = useState<Record<string, Form>>({});
  const form = drafts[termId] ?? toForm(recordsByTerm[termId]);
  const setForm = (change: (form: Form) => Form) =>
    setDrafts((all) => ({
      ...all,
      [termId]: change(all[termId] ?? toForm(recordsByTerm[termId])),
    }));
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const {
    isGenerated,
    canRegenerate,
    notices,
    clearRefused,
    setHeld,
    toggleDecision,
    regenerate,
  } = useCouncilDecisions({
    form,
    setForm,
    results: resultsByTerm[termId] ?? NO_RESULTS,
    lang: remarkLang,
  });

  if (terms.length === 0) {
    return <PanelEmpty>{t("noTerms")}</PanelEmpty>;
  }

  // Terms come in order: the year is decided with the last one.
  const isLastTerm = terms.length > 1 && termId === terms[terms.length - 1].id;

  const handleSave = () => {
    startTransition(async () => {
      const result = await attempt(saveRemark({
        student_id: studentId,
        term_id: termId,
        remark: form.remark,
        details: canManageCouncil
          ? {
              ...(Object.fromEntries(
                COUNCIL_FIELDS.map((f) => [
                  f,
                  form.councilHeld ? form.council[f] : null,
                ])
              ) as Record<CouncilField, boolean | null>),
              ...(Object.fromEntries(
                CONDUCT_FIELDS.map((f) => [
                  f,
                  form.conduct[f].trim() === ""
                    ? null
                    : Number(form.conduct[f]),
                ])
              ) as Record<ConductField, number | null>),
              ...(isLastTerm ? { decision: form.decision } : {}),
            }
          : undefined,
      }));
      if (result === null) return;
      if (result.error === "unjustified_exceeds_total") {
        toast.error(t("errors.unjustified"));
      } else if (result.error === "contradictory_decisions") {
        toast.error(t("errors.contradictory"));
      } else if (result.error) {
        toast.error(t("errors.generic"));
      } else {
        toast.success(
          result.notifiedParents == null
            ? t("saved")
            : t("savedHours", { count: result.notifiedParents })
        );
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t("term")}
          className="flex flex-wrap gap-2"
        >
          {terms.map((term) => (
            <button
              key={term.id}
              type="button"
              aria-pressed={term.id === termId}
              onClick={() => {
                setTermId(term.id);
                clearRefused();
              }}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors",
                term.id === termId
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {periodName(term.name, locale)}
            </button>
          ))}
        </div>
        <Button asChild variant="outline">
          <a
            href={`/students/${studentId}/report-card?termId=${termId}`}
            target="_blank"
            rel="noreferrer"
          >
            <Download className="size-4" />
            {t("pdf")}
          </a>
        </Button>
      </div>

      {canManageCouncil && (
        <>
          <Panel title={t("conductTitle")}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {CONDUCT_FIELDS.map((field) => (
                <div
                  key={field}
                  className="flex flex-col justify-end gap-1.5"
                >
                  <Label htmlFor={field}>{t(`fields.${field}`)}</Label>
                  <Input
                    id={field}
                    type="number"
                    min={0}
                    step="any"
                    value={form.conduct[field]}
                    onChange={(e) => {
                      const { value } = e.target;
                      setForm((f) => ({
                        ...f,
                        conduct: { ...f.conduct, [field]: value },
                      }));
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t("conductHint")}</p>
          </Panel>

          <Panel title={t("councilTitle")}>
            <Label
              htmlFor="councilHeld"
              className="flex min-h-11 w-fit items-center gap-3 font-semibold"
            >
              <Checkbox
                id="councilHeld"
                checked={form.councilHeld}
                onCheckedChange={(checked) => void setHeld(checked === true)}
              />
              {t("councilHeld")}
            </Label>
            <p className="mb-4 text-xs text-muted-foreground">
              {t("councilHint")}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {COUNCIL_FIELDS.map((field) => (
                <Label
                  key={field}
                  htmlFor={field}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-xl border px-4 transition-colors",
                    !form.councilHeld
                      ? "text-muted-foreground"
                      : form.council[field]
                        ? "border-primary/40 bg-brand-soft"
                        : "hover:bg-brand-soft"
                  )}
                >
                  <Checkbox
                    id={field}
                    disabled={!form.councilHeld}
                    checked={form.councilHeld && form.council[field]}
                    onCheckedChange={(checked) =>
                      void toggleDecision(field, checked === true)
                    }
                  />
                  {t(`fields.${field}`)}
                </Label>
              ))}
            </div>
            {notices}
            {isLastTerm && (
              <div className="mt-6 border-t pt-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="year-decision">{t("yearDecision")}</Label>
              <Select
                value={form.decision ?? NO_DECISION}
                onValueChange={(value) =>
                  setForm((f) => ({
                    ...f,
                    decision:
                      YEAR_DECISIONS.find((d) => d === value) ?? null,
                  }))
                }
              >
                <SelectTrigger id="year-decision" className="w-full sm:w-80">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_DECISION}>
                    {t("decisions.none")}
                  </SelectItem>
                  {YEAR_DECISIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {t(`decisions.${d}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {t("yearDecisionHint")}
              </p>
            </div>
              </div>
            )}
          </Panel>
        </>
      )}

      {canManageRemark && (
        <Panel
          title={t("remark")}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canRegenerate}
              onClick={regenerate}
            >
              <RefreshCw className="size-4" />
              {t("regenerate")}
            </Button>
          }
        >
          <Textarea
            id="council-remark"
            aria-label={t("remark")}
            aria-describedby="council-remark-origin"
            value={form.remark}
            onChange={(e) => {
              const remark = e.target.value;
              setForm((f) => ({ ...f, remark, keepRemark: false }));
            }}
            rows={3}
            maxLength={REMARK_MAX_LENGTH}
          />
          <p
            id="council-remark-origin"
            className="mt-2 text-xs text-muted-foreground"
          >
            {t(
              form.remark.trim() === ""
                ? "remarkEmpty"
                : isGenerated
                  ? "remarkGenerated"
                  : "remarkCustom"
            )}
          </p>
          <Button
            className="mt-4 max-sm:w-full"
            disabled={isPending || (!canManageCouncil && !form.remark.trim())}
            onClick={handleSave}
          >
            {t("save")}
          </Button>
        </Panel>
      )}
    </div>
  );
}
