"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, CircleCheck } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { ClassOptions } from "../students/student-dialog";
import type { ClassOption } from "../students/students-browser";
import { periodName } from "@/lib/names";

export type EntryClass = ClassOption & {
  students: number;
  subjects: { id: string; name: string }[];
};
export type EntryTerm = {
  id: string;
  name: string;
  section: ClassOption["section"];
  sequences: { id: string; name: string }[];
};

/** A class and a sequence, then how far each subject's grades have got. */
export function GradeEntryPicker({
  classes,
  terms,
  entered,
}: {
  classes: EntryClass[];
  terms: EntryTerm[];
  /** Grades entered, by `class:subject:sequence`. */
  entered: Record<string, number>;
}) {
  const t = useTranslations("gradeEntry");
  const locale = useLocale();
  const params = useSearchParams();

  // In the address, so that coming back from the grid returns here.
  const klass =
    classes.find((c) => c.id === params.get("class")) ?? classes[0];
  const own = useMemo(
    () => terms.filter((term) => term.section === klass?.section),
    [terms, klass]
  );
  const sequences = own.flatMap((term) => term.sequences);
  const count = (subjectId: string, sequenceId: string) =>
    entered[`${klass.id}:${subjectId}:${sequenceId}`] ?? 0;
  const sequence =
    sequences.find((s) => s.id === params.get("sequence")) ??
    // The one being worked on: the last with grades, or the first.
    sequences.findLast?.((s) =>
      klass.subjects.some((subject) => count(subject.id, s.id) > 0)
    ) ??
    sequences[0];

  const choose = (classId: string, sequenceId?: string) => {
    const next = new URLSearchParams({ class: classId });
    if (sequenceId) next.set("sequence", sequenceId);
    window.history.replaceState(null, "", `?${next}`);
  };

  if (!klass) return <Empty>{t("noClass")}</Empty>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-5 2xl:flex-row 2xl:items-end 2xl:gap-8">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="entry-class">{t("class")}</Label>
          <Select value={klass.id} onValueChange={(id) => choose(id)}>
            <SelectTrigger
              id="entry-class"
              className="w-full data-[size=default]:h-11 sm:w-64"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <ClassOptions classes={classes} />
            </SelectContent>
          </Select>
        </div>
        {sequence && (
          <div className="grid flex-1 gap-4 sm:grid-cols-3">
            {own.map((term) => (
              <div key={term.id} className="flex min-w-0 flex-col gap-1.5">
                <p className="text-sm font-medium text-muted-foreground">
                  {periodName(term.name, locale)}
                </p>
                <div className="flex flex-wrap gap-2 sm:max-lg:flex-col xl:flex-nowrap">
                  {term.sequences.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={s.id === sequence.id}
                      onClick={() => choose(klass.id, s.id)}
                      className={cn(
                        "min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold transition-colors",
                        s.id === sequence.id
                          ? "border-transparent bg-primary text-primary-foreground"
                          : "bg-card text-muted-foreground hover:bg-brand-soft hover:text-foreground"
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!sequence ? (
        <Empty>{t("noSequence")}</Empty>
      ) : klass.subjects.length === 0 ? (
        <Empty>{t("noSubject")}</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {klass.subjects.map((subject) => {
            const done = Math.min(
              klass.students,
              count(subject.id, sequence.id)
            );
            const complete = klass.students > 0 && done === klass.students;
            return (
              <li key={subject.id}>
                <Link
                  href={`/grades/${klass.id}/${subject.id}/${sequence.id}`}
                  className="flex h-full flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors hover:border-brand-ink/40 hover:bg-brand-soft"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 font-semibold wrap-break-word">
                      {subject.name}
                    </span>
                    <span className="mt-0.5 text-muted-foreground">
                      <LinkPending>
                        <ChevronRight aria-hidden className="size-4" />
                      </LinkPending>
                    </span>
                  </span>
                  <span className="flex flex-col gap-2">
                    <span
                      className={cn(
                        "flex items-center gap-1.5 text-xs",
                        complete
                          ? "font-semibold text-success"
                          : "text-muted-foreground"
                      )}
                    >
                      {complete && (
                        <CircleCheck aria-hidden className="size-3.5" />
                      )}
                      {complete
                        ? t("allEntered")
                        : t("progress", { done, total: klass.students })}
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <span
                        className={cn(
                          "block h-full rounded-full",
                          complete ? "bg-success" : "bg-primary"
                        )}
                        style={{
                          width: `${klass.students > 0 ? (done / klass.students) * 100 : 0}%`,
                        }}
                      />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <p className="rounded-xl bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
