import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  Award,
  CircleCheck,
  Download,
  type LucideIcon,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SubjectAverage } from "@/lib/grades";
import { mentionForAverage } from "@/lib/mentions";
import { cn } from "@/lib/utils";

const MAX = 20;
const PASS = 10;
/** From here on a subject counts as a strength ("Assez Bien"). */
const STRONG = 12;
/** How many subjects the highlights name at most. */
const HIGHLIGHTS = 3;

type Result = {
  average: number | null;
  rank: number | null;
  classSize: number;
};
type Term = { id: string; name: string };

export async function getResultLabels() {
  const [t, format, locale] = await Promise.all([
    getTranslations("portal.results"),
    getFormatter(),
    getLocale(),
  ]);
  return {
    t,
    locale,
    score: (n: number | null) =>
      n === null
        ? "—"
        : format.number(n, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
    mention: (n: number | null) =>
      mentionForAverage(n, locale === "en" ? "en" : "fr"),
  };
}

/** Bar out of 20 with a mark at 10. The figure is always written next to it. */
function ScoreBar({ value, className }: { value: number | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("relative block h-1.5 rounded-full bg-muted", className)}
    >
      {value !== null && (
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            value >= PASS ? "bg-success" : "bg-destructive"
          )}
          style={{ width: `${(value / MAX) * 100}%` }}
        />
      )}
      <span className="absolute -inset-y-1 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-foreground/45" />
    </span>
  );
}

function MentionBadge({ average, label }: { average: number | null; label: string | null }) {
  if (average === null || !label) return null;
  return (
    <Badge
      variant={average >= PASS ? "default" : "destructive"}
      className={cn("px-3 py-1", average >= PASS && "bg-success/10 text-success")}
    >
      {label}
    </Badge>
  );
}

/** What changed since the previous term, from the displayed figures. */
function Change({
  value,
  previous,
  score,
}: {
  value: number | null;
  previous: number | null;
  score: (n: number) => string;
}) {
  if (value === null || previous === null) return null;
  const change = Number(value.toFixed(2)) - Number(previous.toFixed(2));
  if (change === 0) return null;
  const Trend = change > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold tabular-nums",
        change > 0 ? "text-success" : "text-destructive"
      )}
    >
      <Trend aria-hidden className="size-3.5" />
      {change > 0 ? "+" : "−"}
      {score(Math.abs(change))}
    </span>
  );
}

/** The average as a ring filled out of 20, on the dark panel. */
function Ring({ value, text }: { value: number | null; text: string }) {
  return (
    <div className="relative size-32 shrink-0 sm:size-36">
      <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          strokeWidth="8"
          className="stroke-white/20"
        />
        {value !== null && value > 0 && (
          <circle
            cx="50"
            cy="50"
            r="43"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${(value / MAX) * 100} 100`}
            className="stroke-white"
          />
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tracking-tight tabular-nums">
          {text}
        </span>
        <span className="text-sm text-white/80">/ {MAX}</span>
      </p>
    </div>
  );
}

/** Year to date: average, rank, mention and how each term went. */
export async function AnnualSummary({
  year,
  terms,
}: {
  year: Result;
  terms: { term: Term; average: number | null }[];
}) {
  const { t, score, mention } = await getResultLabels();
  const label = mention(year.average);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="flex items-center gap-5 rounded-2xl bg-hero p-5 text-white shadow-sm sm:gap-8 sm:p-6">
        <Ring value={year.average} text={score(year.average)} />
        <div className="flex min-w-0 flex-col items-start gap-3">
          <h2 className="text-lg leading-tight font-bold tracking-tight sm:text-xl">
            {t("annualAverage")}
          </h2>
          {label && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              {label}
            </span>
          )}
          <p className="text-sm text-white/80">
            {t("annualRank")}{" "}
            <strong className="text-base whitespace-nowrap text-white tabular-nums">
              {year.rank !== null ? `${year.rank} / ${year.classSize}` : "—"}
            </strong>
          </p>
        </div>
      </section>

      {terms.length > 0 && (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
          <h2 className="text-sm font-bold tracking-tight">{t("evolution")}</h2>
          <ol className="flex flex-1 flex-col justify-center gap-4">
            {terms.map(({ term, average }, i) => (
              <li key={term.id} className="flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="min-w-0 font-medium wrap-break-word">
                    {term.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Change
                      value={average}
                      previous={i > 0 ? terms[i - 1].average : null}
                      score={score}
                    />
                    <strong className="min-w-11 text-right tabular-nums">
                      {score(average)}
                    </strong>
                  </span>
                </div>
                <ScoreBar value={average} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** One term: its result, the report card to download, then every subject. */
export async function TermResults({
  term,
  report,
  previous,
  pdfHref,
}: {
  term: Term;
  report: Result & { subjects: SubjectAverage[] };
  /** The term before, to show how each subject moved. */
  previous?: { subjects: SubjectAverage[] };
  pdfHref: string;
}) {
  const { t, locale, score, mention } = await getResultLabels();
  const nameOf = (s: SubjectAverage) => (locale === "en" ? s.nameEn : s.nameFr);
  const before = new Map(
    previous?.subjects.map((s) => [s.subjectId, s.average])
  );
  const graded = report.subjects
    .filter((s) => s.average !== null)
    .sort((a, b) => b.average! - a.average!);
  const strong = graded
    .filter((s) => s.average! >= STRONG)
    .slice(0, HIGHLIGHTS);
  const weak = graded
    .filter((s) => s.average! < PASS)
    .reverse()
    .slice(0, HIGHLIGHTS);
  const items = (list: SubjectAverage[]) =>
    list.map((s) => ({
      id: s.subjectId,
      name: nameOf(s),
      score: score(s.average),
    }));

  return (
    <section
      aria-labelledby={`${term.id}-title`}
      className="overflow-hidden rounded-2xl border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b bg-grad-soft p-5 sm:px-6">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2
              id={`${term.id}-title`}
              className="text-lg font-bold tracking-tight sm:text-xl"
            >
              {term.name}
            </h2>
            <MentionBadge
              average={report.average}
              label={mention(report.average)}
            />
          </div>
          {graded.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("termAverage")}</dt>
                <dd className="font-bold tabular-nums">
                  {score(report.average)} / {MAX}
                </dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("rank")}</dt>
                <dd className="font-bold tabular-nums">
                  {report.rank !== null
                    ? `${report.rank} / ${report.classSize}`
                    : "—"}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <a
          href={pdfHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary/65 bg-card px-5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft max-sm:w-full"
        >
          <Download aria-hidden className="size-4" />
          {t("downloadPdf")}
        </a>
      </div>

      {graded.length === 0 ? (
        <p className="p-5 text-sm text-muted-foreground sm:px-6">
          {t("noGrades")}
        </p>
      ) : (
        <div className="flex flex-col gap-6 p-5 sm:p-6">
          <div className="grid gap-3 md:auto-cols-fr md:grid-flow-col">
            {strong.length > 0 && (
              <Highlight
                icon={Award}
                tone="bg-success/10 text-success"
                title={t("strengths")}
                items={items(strong)}
              />
            )}
            {weak.length > 0 ? (
              <Highlight
                icon={Target}
                tone="bg-destructive/10 text-destructive"
                title={t("toImprove")}
                items={items(weak)}
              />
            ) : (
              <Highlight
                icon={CircleCheck}
                tone="bg-success/10 text-success"
                title={t("allPassed")}
                items={[]}
              />
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold tracking-tight">
              {t("allSubjects")}
            </h3>
            <ul className="mt-1 gap-x-12 lg:columns-2">
              {report.subjects.map((s) => (
                <li
                  key={s.subjectId}
                  className="flex break-inside-avoid flex-col gap-2 py-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block font-medium wrap-break-word">
                        {nameOf(s)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("coefficient")} {s.coefficient}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Change
                        value={s.average}
                        previous={before.get(s.subjectId) ?? null}
                        score={score}
                      />
                      <span
                        className={cn(
                          "min-w-12 text-right text-base font-bold tabular-nums",
                          s.average === null
                            ? "text-muted-foreground"
                            : s.average < PASS && "text-destructive"
                        )}
                      >
                        {score(s.average)}
                      </span>
                    </span>
                  </div>
                  <ScoreBar value={s.average} />
                </li>
              ))}
            </ul>
            <p className="pt-3 text-xs text-muted-foreground">
              {t("scale")}
              {previous?.subjects.some((s) => s.average !== null) &&
                ` ${t("changeHint")}`}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

/** The subjects that stand out, best or weakest first. */
function Highlight({
  icon: Icon,
  tone,
  title,
  items,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  items: { id: string; name: string; score: string }[];
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-2xl border p-4">
      <span
        aria-hidden
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          tone
        )}
      >
        <Icon className="size-5" />
      </span>
      <div
        className={cn("min-w-0 flex-1", items.length === 0 && "self-center")}
      >
        <h3 className="text-sm font-bold tracking-tight">{title}</h3>
        {items.length > 0 && (
          <ul className="mt-1.5 flex flex-col gap-1 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4">
                <span className="min-w-0 text-muted-foreground wrap-break-word">
                  {item.name}
                </span>
                <strong className="tabular-nums">{item.score}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
