import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Download, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SubjectAverage } from "@/lib/grades";
import { mentionForAverage } from "@/lib/mentions";
import { cn } from "@/lib/utils";

const MAX = 20;
const PASS = 10;

type Result = {
  average: number | null;
  rank: number | null;
  classSize: number;
};
type Term = { id: string; name: string };

async function getResultLabels() {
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

/** Year to date: average, rank, mention and how each term went. */
export async function AnnualSummary({
  year,
  terms,
}: {
  year: Result;
  terms: { term: Term; average: number | null }[];
}) {
  const { t, score, mention } = await getResultLabels();

  return (
    <section className="grid overflow-hidden rounded-2xl border bg-card shadow-sm lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {t("annualAverage")}
          </h2>
          <MentionBadge average={year.average} label={mention(year.average)} />
        </div>
        <p className="text-4xl font-bold tracking-tight tabular-nums">
          {score(year.average)}
          <span className="text-lg font-medium text-muted-foreground"> / {MAX}</span>
        </p>
        <ScoreBar value={year.average} className="h-2" />
        <p className="text-sm text-muted-foreground">
          {t("annualRank")}{" "}
          <strong className="text-foreground tabular-nums">
            {year.rank !== null ? `${year.rank} / ${year.classSize}` : "—"}
          </strong>
        </p>
      </div>

      {terms.length > 0 && (
        <div className="flex flex-col gap-4 border-t p-5 sm:p-6 lg:border-l lg:border-t-0">
          <h2 className="text-sm font-medium text-muted-foreground">
            {t("evolution")}
          </h2>
          <ol className="flex flex-1 flex-col justify-center gap-4">
            {terms.map(({ term, average }, i) => {
              const previous = i > 0 ? terms[i - 1].average : null;
              // From the displayed figures, so the difference always adds up.
              const change =
                average !== null && previous !== null
                  ? Number(average.toFixed(2)) - Number(previous.toFixed(2))
                  : 0;
              const Trend = change > 0 ? TrendingUp : TrendingDown;
              return (
                <li
                  key={term.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_8.5rem]"
                >
                  <a
                    href={`#${term.id}`}
                    className="truncate font-medium hover:text-brand-ink hover:underline"
                  >
                    {term.name}
                  </a>
                  <ScoreBar
                    value={average}
                    className="order-last col-span-2 sm:order-none sm:col-span-1"
                  />
                  <span className="flex items-center justify-end gap-2 tabular-nums">
                    {change !== 0 && (
                      <span
                        className={cn(
                          "flex items-center gap-1 text-xs font-semibold",
                          change > 0 ? "text-success" : "text-destructive"
                        )}
                      >
                        <Trend aria-hidden className="size-3.5" />
                        {change > 0 ? "+" : "−"}
                        {score(Math.abs(change))}
                      </span>
                    )}
                    <strong className="min-w-11 text-right">{score(average)}</strong>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** One term: its result, the report card to download, then every subject. */
export async function TermResults({
  term,
  report,
  pdfHref,
}: {
  term: Term;
  report: Result & { subjects: SubjectAverage[] };
  pdfHref: string;
}) {
  const { t, locale, score, mention } = await getResultLabels();
  const hasGrades = report.subjects.some((s) => s.average !== null);

  return (
    <section
      id={term.id}
      aria-labelledby={`${term.id}-title`}
      className="scroll-mt-24 rounded-2xl border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={`${term.id}-title`} className="text-lg font-bold tracking-tight">
            {term.name}
          </h2>
          <MentionBadge average={report.average} label={mention(report.average)} />
        </div>
        <a
          href={pdfHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/65 bg-card px-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-soft dark:bg-transparent"
        >
          <Download aria-hidden className="size-4" />
          {t("downloadPdf")}
        </a>
        {hasGrades && (
          <dl className="flex w-full flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex gap-1.5">
              <dt className="text-muted-foreground">{t("termAverage")}</dt>
              <dd className="font-bold tabular-nums">
                {score(report.average)} / {MAX}
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted-foreground">{t("rank")}</dt>
              <dd className="font-bold tabular-nums">
                {report.rank !== null ? `${report.rank} / ${report.classSize}` : "—"}
              </dd>
            </div>
          </dl>
        )}
      </div>

      <div className="border-t px-5 py-3 sm:px-6">
        {!hasGrades ? (
          <p className="py-2 text-sm text-muted-foreground">{t("noGrades")}</p>
        ) : (
          <>
            <ul className="gap-x-12 lg:columns-2">
              {report.subjects.map((s) => (
                <li
                  key={s.subjectId}
                  className="grid break-inside-avoid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_8rem_3rem]"
                >
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {locale === "en" ? s.nameEn : s.nameFr}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("coefficient")} {s.coefficient}
                    </span>
                  </span>
                  <ScoreBar
                    value={s.average}
                    className="order-last col-span-2 sm:order-none sm:col-span-1"
                  />
                  <span
                    className={cn(
                      "text-right text-base font-bold tabular-nums",
                      s.average === null
                        ? "text-muted-foreground"
                        : s.average < PASS && "text-destructive"
                    )}
                  >
                    {score(s.average)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="pb-1 pt-2 text-xs text-muted-foreground">{t("scale")}</p>
          </>
        )}
      </div>
    </section>
  );
}
