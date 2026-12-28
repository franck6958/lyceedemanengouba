import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  CalendarRange,
  HandCoins,
  Receipt,
  Scale,
} from "lucide-react";
import { FeeFigures } from "@/components/fee-figures";
import { Figure } from "@/components/figure";
import { PagedList } from "@/components/paged-list";
import { PortalEmpty } from "@/components/portal-empty";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { chipTone } from "@/lib/chip-tone";
import { getFeeTotals } from "@/lib/finance/students";
import { getFinanceSummary, recoveryRate } from "@/lib/finance/summary";

/** Home of the bursar's space: what came in and went out, and what is still owed. */
export default async function FinancePage() {
  const profile = await requireFinance(...FINANCE_ROLES);
  const [t, format, summary, totals] = await Promise.all([
    getTranslations("intendance"),
    getFormatter(),
    getFinanceSummary(profile.establishmentId),
    getFeeTotals(profile.establishmentId),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const percent = (of: { due: number; left: number }) => {
    const rate = recoveryRate(of);
    // Rounded down: 100 % only when nothing is left.
    return rate === null ? "—" : `${Math.floor(rate * 100)}\u00a0%`;
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        {summary && (
          <p className="mt-1 text-sm text-muted-foreground">
            {t("year", { year: summary.year })}
          </p>
        )}
      </section>
      {summary && totals && (
        <FeeFigures totals={totals} arrears={summary.arrears} />
      )}
      {summary ? (
        <>
        <section className="@container">
          <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {(["today", "month", "total"] as const).map((key, n) => (
              <Figure
                key={key}
                icon={[HandCoins, CalendarDays, CalendarRange][n]}
                tone={chipTone(n)}
                label={t(key)}
                value={money(summary[key].amount)}
                detail={t("payments", { count: summary[key].count })}
              />
            ))}
            <Figure
              icon={Receipt}
              tone={chipTone(3)}
              label={t("spent")}
              value={money(summary.spent.total)}
              detail={t("spentDetail", {
                today: money(summary.spent.today),
                month: money(summary.spent.month),
              })}
            />
            <Figure
              icon={Scale}
              tone={chipTone(4)}
              label={t("balance")}
              value={money(summary.balance)}
              detail={t("balanceDetail")}
            />
          </div>
        </section>
        {summary.classes.length > 0 && (
          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-bold tracking-tight">{t("recovery")}</h2>
            <PagedList
              label={t("recovery")}
              className="grid gap-x-8 gap-y-4 md:grid-cols-2"
              items={summary.classes.map((c) => (
                <li key={c.id} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 font-semibold wrap-break-word">{c.name}</span>
                    <span className="font-bold tabular-nums">{percent(c)}</span>
                  </div>
                  <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand-ink"
                      style={{ width: `${(recoveryRate(c) ?? 0) * 100}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {t("recoveryLeft", { left: money(c.left), due: money(c.due) })}
                  </p>
                </li>
              ))}
            />
          </section>
        )}
        </>
      ) : (
        <PortalEmpty message={t("noYear")} />
      )}
    </div>
  );
}
