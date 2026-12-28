"use client";

import { useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarDays, CircleCheck, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";
import { createSequence, createTerm, setTermStart } from "./actions";
import { periodName } from "@/lib/names";

type Period = { id: string; name: string; order: number };
type TermRow = Period & { startsOn: string | null; sequences: Period[] };
export type SectionTerms = {
  id: string;
  code: "FR" | "EN";
  terms: TermRow[];
};

/** A school year has three terms of two sequences. */
const TERMS = 3;
const SEQUENCES = 2;

/** Suggested names, in the language the section works in. */
const NAMES = {
  FR: { term: "Trimestre", sequence: "Séquence" },
  EN: { term: "Term", sequence: "Sequence" },
} as const;

/** What is being added, with its place and the name suggested for it. */
type Adding = {
  parent: { sectionId: string } | { term: TermRow };
  order: number;
  name: string;
};

const freeOrder = (periods: Period[], max: number) =>
  Array.from({ length: max }, (_, i) => i + 1).find(
    (order) => !periods.some((p) => p.order === order)
  );

/** The terms of each section side by side, with what is still missing. */
export function TermsManager({
  sections,
  schoolYear,
}: {
  sections: SectionTerms[];
  schoolYear: { id: string; start: string; end: string };
}) {
  const t = useTranslations("terms");
  const locale = useLocale();
  const tSections = useTranslations("sections");
  const format = useFormatter();
  const [adding, setAdding] = useState<Adding | null>(null);
  const [dating, setDating] = useState<TermRow | null>(null);

  return (
    <div className="flex flex-col gap-6">
      {sections.map((section, i) => {
        const names = NAMES[section.code];
        const nextTerm = freeOrder(section.terms, TERMS);
        const complete =
          nextTerm === undefined &&
          section.terms.every((term) => !freeOrder(term.sequences, SEQUENCES));

        return (
          <section key={section.id} className="flex flex-col gap-3">
            <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold tracking-tight">
                {tSections(section.code)}
              </h3>
              {complete && (
                <Badge className="bg-success/10 px-3 py-1 text-success">
                  <CircleCheck aria-hidden />
                  {t("complete")}
                </Badge>
              )}
            </div>
            <ol className="grid gap-3 md:grid-cols-3">
              {section.terms.map((term) => {
                const next = freeOrder(term.sequences, SEQUENCES);
                return (
                  <li
                    key={term.id}
                    className="flex min-w-0 flex-col gap-3 rounded-2xl border p-4"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-xl font-bold tabular-nums",
                          chipTone(i)
                        )}
                      >
                        {term.order}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold wrap-break-word">
                          {periodName(term.name, locale)}
                        </p>
                        <button
                          type="button"
                          aria-label={t("startOf", { term: periodName(term.name, locale) })}
                          onClick={() => setDating(term)}
                          className={cn(
                            "inline-flex min-h-7 items-center gap-1.5 text-start text-xs font-medium underline-offset-4 hover:underline",
                            term.startsOn || term.order === 1
                              ? "text-muted-foreground"
                              : "text-warning"
                          )}
                        >
                          <CalendarDays
                            aria-hidden
                            className="size-3.5 shrink-0"
                          />
                          {term.startsOn || term.order === 1
                            ? t("startsOn", {
                                date: format.dateTime(
                                  new Date(term.startsOn ?? schoolYear.start),
                                  { dateStyle: "medium", timeZone: "UTC" }
                                ),
                              })
                            : t("noStart")}
                        </button>
                      </div>
                    </div>
                    <ul className="flex flex-wrap gap-2">
                      {term.sequences.map((sequence) => (
                        <li
                          key={sequence.id}
                          className="flex min-h-9 items-center rounded-full bg-muted px-3.5 text-sm font-medium"
                        >
                          {periodName(sequence.name, locale)}
                        </li>
                      ))}
                      {next && (
                        <li>
                          <button
                            type="button"
                            aria-label={t("addSequenceTo", { term: periodName(term.name, locale) })}
                            onClick={() =>
                              setAdding({
                                parent: { term },
                                order: next,
                                // Numbered through the year, not the term.
                                name: `${names.sequence} ${(term.order - 1) * SEQUENCES + next}`,
                              })
                            }
                            className="flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-primary/65 px-3.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft"
                          >
                            <Plus aria-hidden className="size-4" />
                            {t("sequence")}
                          </button>
                        </li>
                      )}
                    </ul>
                  </li>
                );
              })}
              {nextTerm && (
                <li>
                  <button
                    type="button"
                    aria-label={`${t("newTerm")} : ${tSections(section.code)}`}
                    onClick={() =>
                      setAdding({
                        parent: { sectionId: section.id },
                        order: nextTerm,
                        name: `${names.term} ${nextTerm}`,
                      })
                    }
                    className="flex size-full min-h-16 items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/65 p-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft"
                  >
                    <Plus aria-hidden className="size-4" />
                    {t("newTerm")}
                  </button>
                </li>
              )}
            </ol>
          </section>
        );
      })}

      {dating && (
        <StartDialog
          term={dating}
          schoolYear={schoolYear}
          onClose={() => setDating(null)}
        />
      )}
      {adding && (
        <AddDialog
          adding={adding}
          schoolYearId={schoolYear.id}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}

function StartDialog({
  term,
  schoolYear,
  onClose,
}: {
  term: TermRow;
  schoolYear: { start: string; end: string };
  onClose: () => void;
}) {
  const t = useTranslations("terms");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const [date, setDate] = useState(
    term.startsOn ?? (term.order === 1 ? schoolYear.start : "")
  );
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("startOf", { term: periodName(term.name, locale) })}</DialogTitle>
          <DialogDescription>{t("startHint")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await attempt(setTermStart({
                term_id: term.id,
                starts_on: date || null,
              }));
              if (result === null) return;
              if (result.error) {
                toast.error(
                  t(
                    result.error === "invalid"
                      ? "error"
                      : `startErrors.${result.error}`
                  )
                );
                return;
              }
              toast.success(t("startSaved"));
              onClose();
            });
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="term-start">{t("firstDay")}</Label>
            <Input
              id="term-start"
              type="date"
              min={schoolYear.start}
              max={schoolYear.end}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddDialog({
  adding: { parent, order, name: suggested },
  schoolYearId,
  onClose,
}: {
  adding: Adding;
  schoolYearId: string;
  onClose: () => void;
}) {
  const t = useTranslations("terms");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const [name, setName] = useState(suggested);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const isTerm = "sectionId" in parent;

  const save = () =>
    startTransition(async () => {
      const values = { name: name.trim(), order };
      const result = isTerm
        ? await attempt(createTerm({
            ...values,
            section_id: parent.sectionId,
            school_year_id: schoolYearId,
          }))
        : await attempt(createSequence({ ...values, term_id: parent.term.id }));
      if (result === null) return;
      if (result.error) {
        toast.error(t(result.error === "duplicate" ? "duplicate" : "error"));
        return;
      }
      toast.success(t(isTerm ? "termCreated" : "sequenceCreated"));
      onClose();
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isTerm
              ? t("newTerm")
              : t("newSequence", { term: periodName(parent.term.name, locale) })}
          </DialogTitle>
          <DialogDescription>{t("nameHint")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="period-name">{t("name")}</Label>
            <Input
              id="period-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending || !name.trim()}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
