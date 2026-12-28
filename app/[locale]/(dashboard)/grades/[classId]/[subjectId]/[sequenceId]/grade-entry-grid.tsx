"use client";

import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { LoaderCircle, Save, TriangleAlert } from "lucide-react";
import { initialsOf, RowTile } from "@/components/row-tile";
import { RingGauge } from "@/components/ring-gauge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { saveGrades } from "../../../actions";
import { VoiceDictation } from "./voice-dictation";

type StudentRow = {
  id: string;
  name: string;
  matricule: string;
  score: number | null;
};

/** What was typed, with a comma or a point; undefined if it is not a grade. */
function parseScore(text: string): number | null | undefined {
  const raw = text.trim().replace(",", ".");
  if (raw === "") return null;
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(raw)) return undefined;
  const score = Number(raw);
  return score <= 20 ? score : undefined;
}

const scoreText = (score: number, locale: string) =>
  score.toLocaleString(locale);

export function GradeEntryGrid({
  classId,
  subjectId,
  sequenceId,
  students,
}: {
  classId: string;
  subjectId: string;
  sequenceId: string;
  students: StudentRow[];
}) {
  const t = useTranslations("gradeEntry");
  const tColumns = useTranslations("columns");
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(students.map((s) => [s.id, s.score]))
  );
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      students.map((s) => [
        s.id,
        s.score === null ? "" : scoreText(s.score, locale),
      ])
    )
  );

  /** Whose grade is being dictated. */
  const [dictated, setDictated] = useState<string | null>(null);
  const type = (id: string, text: string) =>
    setTyped((all) => ({ ...all, [id]: text }));

  const rows = students.map((s) => {
    const score = parseScore(typed[s.id]);
    return { ...s, score, changed: score !== saved[s.id] };
  });
  const invalid = rows.filter((r) => r.score === undefined).length;
  const changed = rows.filter((r) => r.changed);
  const unsaved = changed.length > 0;
  const scores = rows.flatMap((r) =>
    typeof r.score === "number" ? [r.score] : []
  );
  const number = (n: number) =>
    format.number(n, { maximumFractionDigits: 2 });

  /** The user agreed to lose them: the browser need not ask again. */
  const leaving = useRef(false);
  const askToLeave = useEffectEvent(async (url: URL) => {
    const leave = await confirm({
      title: t("leaveTitle"),
      description: t("leaveText", { count: changed.length }),
      confirmLabel: t("leaveConfirm"),
      cancelLabel: t("leaveCancel"),
      destructive: true,
      icon: TriangleAlert,
    });
    if (!leave) return;
    leaving.current = true;
    if (url.origin === location.origin)
      router.push(url.pathname + url.search + url.hash);
    else location.assign(url);
  });

  // Leaving with grades that were typed but not saved would lose them.
  useEffect(() => {
    if (!unsaved) return;
    leaving.current = false;
    // Closing the tab: only the browser's own window can ask.
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      // Opened in another tab: this page stays.
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      askToLeave(new URL(link.href));
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);

  const save = () =>
    startTransition(async () => {
      const sent = changed.map((r) => ({
        student_id: r.id,
        score: r.score ?? null,
      }));
      const result = await saveGrades({
        class_id: classId,
        subject_id: subjectId,
        sequence_id: sequenceId,
        grades: sent,
        // Without network, the grades typed stay on the page.
      }).catch(() => ({ error: "network" as const }));
      if (result.error) {
        toast.error(t("error"));
        return;
      }
      setSaved((all) => ({
        ...all,
        ...Object.fromEntries(sent.map((g) => [g.student_id, g.score])),
      }));
      toast.success(t("saved"));
    });

  // Enter and the arrows go from student to student, as in a spreadsheet.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    const step =
      e.key === "Enter" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = document.getElementById(
      `score-${students[index + step]?.id}`
    ) as HTMLInputElement | null;
    next?.focus();
    next?.select();
  };

  if (students.length === 0) {
    return (
      <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-sm">
        {t("noStudent")}
      </p>
    );
  }

  const figures = [
    {
      label: t("average"),
      value: scores.length
        ? number(scores.reduce((sum, n) => sum + n, 0) / scores.length)
        : "–",
    },
    {
      label: t("passed"),
      value: scores.length
        ? `${scores.filter((n) => n >= 10).length} / ${scores.length}`
        : "–",
    },
    {
      label: t("highest"),
      value: scores.length ? number(Math.max(...scores)) : "–",
    },
    {
      label: t("lowest"),
      value: scores.length ? number(Math.min(...scores)) : "–",
    },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="flex items-center gap-5 rounded-2xl bg-hero p-5 text-white shadow-sm lg:sticky lg:top-24 lg:order-last lg:flex-col lg:items-stretch lg:p-6">
        <div className="lg:self-center">
          <RingGauge percent={(scores.length / students.length) * 100}>
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {scores.length}
            </span>
            <span className="text-sm text-white/80">
              {t("outOf", { total: students.length })}
            </span>
          </RingGauge>
        </div>
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-3 text-center sm:max-lg:grid-cols-4">
          {figures.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-white/80">{label}</dt>
              <dd className="mt-0.5 text-lg font-bold tracking-tight tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        <VoiceDictation
          students={students}
          gradeOf={(id) => typed[id]}
          onGrade={(id, score) => type(id, scoreText(score, locale))}
          onUndo={type}
          onTurn={setDictated}
        />
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 pe-0 text-end">
                <span className="sr-only">{tColumns("number")}</span>
              </TableHead>
              <TableHead>{tColumns("student")}</TableHead>
              <TableHead className="w-40 text-end">
                {tColumns("grade")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow
                key={r.id}
                className={cn(
                  "focus-within:bg-brand-soft",
                  dictated === r.id && "bg-brand-soft"
                )}
              >
                <TableCell className="py-2 pe-0 text-end text-xs text-muted-foreground tabular-nums">
                  {i + 1}
                </TableCell>
                <TableCell className="py-2 whitespace-normal">
                  <label
                    htmlFor={`score-${r.id}`}
                    className="flex items-center gap-3"
                  >
                    <RowTile className="max-sm:hidden">{initialsOf(r.name)}</RowTile>
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-break-word">
                        {r.name}
                      </span>
                      <span
                        id={`note-${r.id}`}
                        className={cn(
                          "block text-xs",
                          r.score === undefined
                            ? "font-medium text-destructive"
                            : "text-muted-foreground"
                        )}
                      >
                        {r.score === undefined ? t("invalid") : r.matricule}
                      </span>
                    </span>
                  </label>
                </TableCell>
                <TableCell className="py-2 ps-0">
                  <span className="flex items-center justify-end gap-2">
                    {r.changed && r.score !== undefined && (
                      <span
                        aria-hidden
                        title={t("unsaved", { count: 1 })}
                        className="size-2 shrink-0 rounded-full bg-warning"
                      />
                    )}
                    <Input
                      id={`score-${r.id}`}
                      // Not a number field: scrolling over it would change grades.
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={5}
                      value={typed[r.id]}
                      aria-invalid={r.score === undefined}
                      aria-describedby={`note-${r.id}`}
                      onChange={(e) => type(r.id, e.target.value)}
                      onKeyDown={(e) => onKeyDown(e, i)}
                      className={cn(
                        "h-11 w-20 bg-card text-center text-base font-bold tabular-nums",
                        typeof r.score === "number" &&
                          r.score < 10 &&
                          "text-destructive"
                      )}
                    />
                    <span aria-hidden className="text-muted-foreground">
                      / 20
                    </span>
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="sticky bottom-28 z-20 flex items-center justify-between gap-3 rounded-2xl border bg-card p-2 ps-4 shadow-lg lg:bottom-4">
          <div className="min-w-0 text-sm">
            <p className="font-bold">
              {t("progress", { done: scores.length, total: students.length })}
            </p>
            <p
              role="status"
              className={cn(
                "text-xs",
                invalid > 0
                  ? "text-destructive"
                  : unsaved
                    ? "text-warning"
                    : "text-muted-foreground"
              )}
            >
              {invalid > 0
                ? t("invalidCount", { count: invalid })
                : unsaved
                  ? t("unsaved", { count: changed.length })
                  : t("upToDate")}
            </p>
          </div>
          <Button
            onClick={save}
            disabled={isPending || !unsaved || invalid > 0}
          >
            {isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
            {t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
