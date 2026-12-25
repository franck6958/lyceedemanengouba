"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import type { RemarkLang } from "@/lib/council-messages";
import {
  contradictions,
  generateRemark,
  isGeneratedRemark,
  unusualPairs,
  type CouncilDecisions,
  type RemarkResults,
} from "@/lib/council-remark";
import type { CouncilField } from "@/lib/report-card-fields";

export type CouncilForm = {
  remark: string;
  /** The user chose to keep their own text: don't ask again. */
  keepRemark: boolean;
  councilHeld: boolean;
  council: CouncilDecisions;
};

/**
 * What ticking a decision does, wherever the council's decisions are taken:
 * impossible pairs are refused, unusual ones confirmed, and the remark follows.
 */
export function useCouncilDecisions<F extends CouncilForm>({
  form,
  setForm,
  results,
  lang,
}: {
  form: F;
  setForm: (change: (form: F) => F) => void;
  results: RemarkResults;
  /** Language the report card is printed in. */
  lang: RemarkLang;
}) {
  const t = useTranslations("reportCard");
  const confirm = useConfirm();
  /** Decision that was refused, and those it contradicts. */
  const [refused, setRefused] = useState<{
    field: CouncilField;
    against: CouncilField[];
  } | null>(null);

  const remarkOf = (f: CouncilForm) =>
    generateRemark(results, f.councilHeld ? f.council : null, lang);
  const names = (fields: CouncilField[]) =>
    fields.map((f) => t("quoted", { name: t(`fields.${f}`) })).join(", ");
  const generated = remarkOf(form);
  const isGenerated = isGeneratedRemark(form.remark, results, lang);
  const unusual = form.councilHeld ? unusualPairs(form.council) : null;

  /** Applies a change of decisions, and has the remark follow. A text somebody
   *  wrote is only replaced with their agreement. */
  const decide = async (
    change: Pick<CouncilForm, "councilHeld" | "council">
  ) => {
    const remark = remarkOf({ ...form, ...change });
    setForm((f) => ({ ...f, ...change }));
    if (remark === generated || remark === form.remark) return;
    const replace =
      isGenerated ||
      (remark !== "" &&
        !form.keepRemark &&
        (await confirm({
          title: t("replaceTitle"),
          description: t("replaceText"),
          confirmLabel: t("replaceConfirm"),
          cancelLabel: t("replaceCancel"),
          icon: RefreshCw,
        })));
    setForm((f) =>
      replace ? { ...f, remark, keepRemark: false } : { ...f, keepRemark: true }
    );
  };

  const setHeld = (councilHeld: boolean) => {
    setRefused(null);
    return decide({ councilHeld, council: form.council });
  };

  const toggleDecision = async (field: CouncilField, checked: boolean) => {
    const council = { ...form.council, [field]: checked };
    setRefused(null);
    if (checked) {
      const against =
        field === "workBlame"
          ? contradictions(council)
          : contradictions(council).includes(field)
            ? (["workBlame"] as CouncilField[])
            : [];
      if (against.length > 0) {
        setRefused({ field, against });
        return;
      }
      const pair = unusualPairs(council);
      const involved =
        pair && [...pair.rewards, ...pair.sanctions].includes(field);
      if (
        involved &&
        !(await confirm({
          title: t("unusualTitle"),
          description: t("unusualText", {
            rewards: names(pair.rewards),
            sanctions: names(pair.sanctions),
          }),
          confirmLabel: t("unusualConfirm"),
          icon: TriangleAlert,
        }))
      ) {
        return;
      }
    }
    await decide({ councilHeld: form.councilHeld, council });
  };

  const regenerate = async () => {
    if (
      !isGenerated &&
      !(await confirm({
        title: t("replaceTitle"),
        description: t("regenerateText"),
        confirmLabel: t("replaceConfirm"),
        cancelLabel: t("replaceCancel"),
        icon: RefreshCw,
      }))
    ) {
      return;
    }
    setForm((f) => ({ ...f, remark: generated, keepRemark: false }));
  };

  /** Why the last decision was refused, or what to check about this set. */
  const notices = (
    <>
      {refused && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("refused", {
            field: names([refused.field]),
            against: names(refused.against),
          })}
        </p>
      )}
      {unusual && (
        <p
          role="status"
          className="mt-3 flex items-start gap-2.5 rounded-xl bg-warning/10 px-4 py-3 text-sm"
        >
          <TriangleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-warning"
          />
          {t("unusual", {
            rewards: names(unusual.rewards),
            sanctions: names(unusual.sanctions),
          })}
        </p>
      )}
    </>
  );

  return {
    isGenerated,
    canRegenerate: generated !== "" && form.remark !== generated,
    notices,
    clearRefused: () => setRefused(null),
    setHeld,
    toggleDecision,
    regenerate,
  };
}
