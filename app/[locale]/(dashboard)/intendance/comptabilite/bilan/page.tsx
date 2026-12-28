import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { getReport } from "@/lib/finance/book";
import {
  categoryLabel,
  methodLabel,
  monthLabel,
  periodLabel,
} from "@/lib/finance/book-labels";
import { readPeriod } from "@/lib/finance/period";
import { cn } from "@/lib/utils";
import { PeriodBar } from "../period-bar";
import { usualPeriods } from "../usual-periods";

/** What came in and went out over a period, and the balances around it. */
export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const period = readPeriod(await searchParams);
  const [t, tMethods, tCategories, format, usual, r] = await Promise.all([
    getTranslations("accounting"),
    getTranslations("paymentMethods"),
    getTranslations("expenseCategories"),
    getFormatter(),
    usualPeriods(establishmentId),
    getReport(establishmentId, period),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const total = (b: { cash: number; bank: number }) => b.cash + b.bank;

  return (
    <>
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("pages.report")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {periodLabel(format, period)}
        </p>
      </section>
      <PeriodBar type="bilan" period={period} usual={usual} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title={t("fromTo")}>
          <Lines
            rows={[
              [t("opening"), money(total(r.opening))],
              [t("received"), money(r.received)],
              [t("spent"), money(0 - r.spent)],
              ...(r.adjusted !== 0
                ? [[t("adjusted"), money(r.adjusted)] as [string, string]]
                : []),
              ...(r.gaps !== 0
                ? [[t("gaps"), money(r.gaps)] as [string, string]]
                : []),
            ]}
            last={[t("closing"), money(total(r.closing))]}
          />
          <Lines
            rows={[
              [t("inCash"), money(r.closing.cash)],
              [t("atBank"), money(r.closing.bank)],
            ]}
            last={[t("result"), money(r.received - r.spent)]}
          />
        </Panel>
        <Panel title={t("received")}>
          <Lines
            rows={r.byMethod.map(([m, n]) => [methodLabel(tMethods, m), money(n)])}
            last={[t("total"), money(r.received)]}
          />
          {r.byYear.length > 0 && (
            <>
              <h3 className="mt-2 text-sm font-semibold">{t("byYear")}</h3>
              <Lines rows={r.byYear.map(([year, n]) => [year, money(n)])} />
            </>
          )}
        </Panel>
        <Panel title={t("spent")}>
          <Lines
            rows={r.byCategory.map(([c, n]) => [categoryLabel(tCategories, c), money(n)])}
            last={[t("total"), money(r.spent)]}
          />
        </Panel>
        {r.months.length > 1 && (
          <Panel title={t("byMonth")}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t("month")}</th>
                    <th className="px-2 text-end font-medium">{t("received")}</th>
                    <th className="px-2 text-end font-medium">{t("spent")}</th>
                    <th className="text-end font-medium">{t("result")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {r.months.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2.5">{monthLabel(format, m.month)}</td>
                      <td className="px-2 text-end">{format.number(m.received)}</td>
                      <td className="px-2 text-end">{format.number(m.spent)}</td>
                      <td className="text-end font-semibold">
                        {format.number(m.received - m.spent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Lines({
  rows,
  last,
}: {
  rows: [string, string][];
  last?: [string, string];
}) {
  return (
    <dl className="flex flex-col divide-y text-sm">
      {[...rows, ...(last ? [last] : [])].map(([label, value], i) => (
        <div
          key={label}
          className={cn(
            "flex justify-between gap-4 py-2.5",
            last && i === rows.length && "font-bold"
          )}
        >
          <dt className="min-w-0 wrap-break-word">{label}</dt>
          <dd className="shrink-0 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
