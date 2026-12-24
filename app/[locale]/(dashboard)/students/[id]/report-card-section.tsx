"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Download } from "lucide-react";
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
import {
  CONDUCT_FIELDS,
  COUNCIL_FIELDS,
  YEAR_DECISIONS,
  type ConductField,
  type CouncilField,
  type YearDecision,
} from "@/lib/report-card-fields";
import { saveRemark } from "../../grades/actions";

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

export function ReportCardSection({
  studentId,
  terms,
  recordsByTerm,
  canManageRemark,
  canManageCouncil,
}: {
  studentId: string;
  terms: TermOption[];
  recordsByTerm: Record<string, TermRecord>;
  canManageRemark: boolean;
  canManageCouncil: boolean;
}) {
  const t = useTranslations("reportCard");
  const [termId, setTermId] = useState(terms[0]?.id ?? "");
  const [form, setForm] = useState(() =>
    toForm(recordsByTerm[terms[0]?.id ?? ""])
  );
  const [isPending, startTransition] = useTransition();

  if (terms.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("noTerms")}</p>;
  }

  // Terms come in order: the year is decided with the last one.
  const isLastTerm = terms.length > 1 && termId === terms[terms.length - 1].id;

  const handleTermChange = (value: string) => {
    setTermId(value);
    setForm(toForm(recordsByTerm[value]));
  };

  const handleSave = () => {
    startTransition(async () => {
      const result = await saveRemark({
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
      });
      if (result.error === "unjustified_exceeds_total") {
        toast.error(t("errors.unjustified"));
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
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("term")}</Label>
          <Select value={termId} onValueChange={handleTermChange}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {terms.map((term) => (
                <SelectItem key={term.id} value={term.id}>
                  {term.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">
              {t("conductTitle")}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        conduct: { ...f.conduct, [field]: e.target.value },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("conductHint")}</p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">
              {t("councilTitle")}
            </legend>
            <div className="mb-3 flex items-center gap-2">
              <Checkbox
                id="councilHeld"
                checked={form.councilHeld}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, councilHeld: checked === true }))
                }
              />
              <Label htmlFor="councilHeld">{t("councilHeld")}</Label>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              {t("councilHint")}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COUNCIL_FIELDS.map((field) => (
                <div key={field} className="flex items-center gap-2">
                  <Checkbox
                    id={field}
                    disabled={!form.councilHeld}
                    checked={form.councilHeld && form.council[field]}
                    onCheckedChange={(checked) =>
                      setForm((f) => ({
                        ...f,
                        council: { ...f.council, [field]: checked === true },
                      }))
                    }
                  />
                  <Label htmlFor={field}>{t(`fields.${field}`)}</Label>
                </div>
              ))}
            </div>
          </fieldset>

          {isLastTerm && (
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
          )}
        </>
      )}

      {canManageRemark && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="council-remark">{t("remark")}</Label>
          <Textarea
            id="council-remark"
            value={form.remark}
            onChange={(e) =>
              setForm((f) => ({ ...f, remark: e.target.value }))
            }
            rows={3}
            maxLength={500}
          />
          <Button
            size="sm"
            className="self-start"
            disabled={isPending || (!canManageCouncil && !form.remark.trim())}
            onClick={handleSave}
          >
            {t("save")}
          </Button>
        </div>
      )}
    </div>
  );
}
