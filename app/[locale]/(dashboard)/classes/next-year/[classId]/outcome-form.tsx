"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, DoorOpen, type LucideIcon, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { initialsOf, RowTile } from "@/components/row-tile";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAttempt } from "@/components/use-attempt";
import { cn } from "@/lib/utils";
import { saveOutcomes } from "../actions";

type Outcome = "promoted" | "repeating" | "leaving";

export type OutcomeRow = {
  enrollmentId: string;
  name: string;
  matricule: string;
  average: number | null;
  /** What the class council decided on the last report card. */
  council: "promoted" | "repeats" | "excluded" | null;
  saved: Outcome | null;
  suggested: Outcome | null;
  /** Class already recorded for the next year. */
  nextClassId: string | null;
};

type Target = { id: string; name: string; enrolled: number; capacity: number };

/** Those who pass the last year of the school go to no class. */
const NONE = "none";

const CHOICES: { id: Outcome; icon: LucideIcon; on: string }[] = [
  {
    id: "promoted",
    icon: Check,
    on: "border-transparent bg-success/10 text-success",
  },
  {
    id: "repeating",
    icon: RotateCcw,
    on: "border-transparent bg-brand-soft text-brand-ink",
  },
  {
    id: "leaving",
    icon: DoorOpen,
    on: "border-transparent bg-destructive/10 text-destructive",
  },
];

export function OutcomeForm({
  classId,
  rows,
  isLastLevel,
  promotedTo,
  repeatingIn,
  targets,
}: {
  classId: string;
  rows: OutcomeRow[];
  isLastLevel: boolean;
  promotedTo: string | null;
  repeatingIn: string | null;
  targets: Target[];
}) {
  const t = useTranslations("nextYear");
  const format = useFormatter();
  const tColumns = useTranslations("columns");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const [upTo, setUpTo] = useState(isLastLevel ? NONE : (promotedTo ?? ""));
  const [again, setAgain] = useState(repeatingIn ?? "");
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(
      rows.map((r) => [
        r.enrollmentId,
        {
          outcome: r.saved ?? r.suggested,
          // Empty: the class chosen above for the whole class.
          target: r.saved
            ? (r.nextClassId ?? (r.saved === "promoted" ? NONE : ""))
            : (r.nextClassId ?? ""),
        },
      ])
    )
  );

  const targetOf = (row: OutcomeRow) => {
    const { outcome, target } = choices[row.enrollmentId];
    if (outcome === null || outcome === "leaving") return "";
    return target || (outcome === "promoted" ? upTo : again);
  };
  const change = (
    id: string,
    next: Partial<{ outcome: Outcome; target: string }>
  ) =>
    setChoices((all) => ({
      ...all,
      [id]: {
        ...all[id],
        ...next,
        // Another outcome means another class.
        ...(next.outcome && next.outcome !== all[id].outcome && { target: "" }),
      },
    }));

  const decided = rows.filter((r) => choices[r.enrollmentId].outcome);
  const withoutClass = decided.filter(
    (r) => choices[r.enrollmentId].outcome !== "leaving" && !targetOf(r)
  );
  const count = (outcome: Outcome) =>
    rows.filter((r) => choices[r.enrollmentId].outcome === outcome).length;

  const save = () =>
    startTransition(async () => {
      const result = await attempt(saveOutcomes(
        classId,
        decided.map((r) => {
          const target = targetOf(r);
          return {
            enrollmentId: r.enrollmentId,
            outcome: choices[r.enrollmentId].outcome!,
            classId: target && target !== NONE ? target : null,
          };
        })
      ));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("saved", { count: result.enrolled }));
    });

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={DoorOpen}
        title={t("emptyClassTitle")}
        text={t("emptyClassText")}
      />
    );
  }

  const options = (withNone: boolean) => (
    <SelectContent>
      {withNone && <SelectItem value={NONE}>{t("endOfSchool")}</SelectItem>}
      {targets.map((c) => (
        <SelectItem key={c.id} value={c.id}>
          {c.name}{" "}
          <span className="text-muted-foreground">
            {c.capacity > 0 ? `${c.enrolled}/${c.capacity}` : c.enrolled}
          </span>
        </SelectItem>
      ))}
    </SelectContent>
  );

  return (
    <div className="flex flex-col gap-4">
      <section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="up-to">{t("promotedTo")}</Label>
          <Select value={upTo} onValueChange={setUpTo}>
            <SelectTrigger id="up-to" className="w-full data-[size=default]:h-11">
              <SelectValue placeholder={t("chooseClass")} />
            </SelectTrigger>
            {options(true)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="again">{t("repeatingIn")}</Label>
          <Select value={again} onValueChange={setAgain}>
            <SelectTrigger id="again" className="w-full data-[size=default]:h-11">
              <SelectValue placeholder={t("chooseClass")} />
            </SelectTrigger>
            {options(false)}
          </Select>
        </div>
        <p className="text-sm text-muted-foreground sm:col-span-2">
          {t("suggestionHint")}
        </p>
      </section>

      <Table className="lg:table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="max-lg:rounded-e-[0.875rem]">
              {tColumns("student")}
            </TableHead>
            <TableHead className="w-[30rem] max-lg:hidden">
              {tColumns("decision")}
            </TableHead>
            <TableHead className="w-60 max-lg:hidden">
              {tColumns("nextClass")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const { outcome } = choices[r.enrollmentId];
            const target = targetOf(r);
            return (
              // Below a wide screen, the choices go under the name.
              <TableRow
                key={r.enrollmentId}
                className="max-lg:flex max-lg:flex-col"
              >
                <TableCell className="whitespace-normal max-lg:pb-0">
                  <div className="flex items-center gap-3">
                    <RowTile>{initialsOf(r.name)}</RowTile>
                    <div className="min-w-0">
                      <p className="font-semibold wrap-break-word">{r.name}</p>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        {r.matricule} ·{" "}
                        {r.average === null
                          ? t("noAverage")
                          : t("average", {
                              average: format.number(r.average, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              }),
                            })}
                        {r.council && (
                          <Badge variant="secondary">{t(`council.${r.council}`)}</Badge>
                        )}
                        {r.saved && (
                          <Badge className="chip-mint border-transparent">
                            {t("recorded")}
                          </Badge>
                        )}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div
                    role="radiogroup"
                    aria-label={t("outcomeOf", { name: r.name })}
                    className="grid grid-cols-[1fr_1fr_1.4fr] gap-2"
                  >
                    {CHOICES.map(({ id, icon: Icon, on }) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={outcome === id}
                        disabled={isPending}
                        onClick={() => change(r.enrollmentId, { outcome: id })}
                        className={cn(
                          "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold transition-colors max-sm:flex-col max-sm:gap-0.5 max-sm:py-1.5 max-sm:text-xs",
                          outcome === id
                            ? on
                            : "text-muted-foreground hover:bg-muted"
                        )}
                      >
                        <Icon aria-hidden className="size-4 shrink-0" />
                        {t(`outcomes.${id}`)}
                      </button>
                    ))}
                  </div>
                </TableCell>
                <TableCell
                  className={cn(
                    "whitespace-normal max-lg:pt-0",
                    !outcome && "max-lg:hidden"
                  )}
                >
                  {outcome && outcome !== "leaving" ? (
                    <Select
                      value={target}
                      disabled={isPending}
                      onValueChange={(value) =>
                        change(r.enrollmentId, { target: value })
                      }
                    >
                      <SelectTrigger
                        aria-label={t("classOf", { name: r.name })}
                        aria-invalid={!target}
                        className="w-full data-[size=default]:h-11"
                      >
                        <SelectValue placeholder={t("chooseClass")} />
                      </SelectTrigger>
                      {options(outcome === "promoted")}
                    </Select>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {outcome ? t("notEnrolled") : t("toDecide")}
                    </p>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-lg max-md:bottom-24">
        <div className="text-sm">
          <p className="font-semibold">
            {t("classOutcomes", {
              promoted: count("promoted"),
              repeating: count("repeating"),
              leaving: count("leaving"),
            })}
          </p>
          <p
            role="status"
            className={cn(
              withoutClass.length > 0
                ? "text-destructive"
                : "text-muted-foreground"
            )}
          >
            {withoutClass.length > 0
              ? t("withoutClass", { count: withoutClass.length })
              : t("undecided", { count: rows.length - decided.length })}
          </p>
        </div>
        <Button
          className="max-sm:w-full"
          disabled={isPending || decided.length === 0 || withoutClass.length > 0}
          onClick={save}
        >
          <Save />
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
