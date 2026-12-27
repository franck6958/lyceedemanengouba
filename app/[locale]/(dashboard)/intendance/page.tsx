import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  CalendarRange,
  HandCoins,
  type LucideIcon,
  Receipt,
  Scale,
  Wallet,
} from "lucide-react";
import { PortalEmpty } from "@/components/portal-empty";
import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { chipTone } from "@/lib/chip-tone";
import { getFinanceSummary } from "@/lib/finance/summary";
import { cn } from "@/lib/utils";

/** Home of the bursar's space: what came in and went out, and what is still owed. */
export default async function FinancePage() {
  const profile = await requireFinance(...FINANCE_ROLES);
  const [t, format, summary] = await Promise.all([
    getTranslations("intendance"),
    getFormatter(),
    getFinanceSummary(profile.establishmentId),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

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
      {summary ? (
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
              icon={Wallet}
              tone={chipTone(3)}
              label={t("left")}
              value={money(summary.left)}
              detail={
                summary.arrears > 0
                  ? t("expectedArrears", {
                      amount: money(summary.due),
                      arrears: money(summary.arrears),
                    })
                  : t("expected", { amount: money(summary.due) })
              }
            />
            <Figure
              icon={Receipt}
              tone={chipTone(4)}
              label={t("spent")}
              value={money(summary.spent.total)}
              detail={t("spentDetail", {
                today: money(summary.spent.today),
                month: money(summary.spent.month),
              })}
            />
            <Figure
              icon={Scale}
              tone={chipTone(5)}
              label={t("balance")}
              value={money(summary.balance)}
              detail={t("balanceDetail")}
            />
          </div>
        </section>
      ) : (
        <PortalEmpty message={t("noYear")} />
      )}
    </div>
  );
}

function Figure({
  icon: Icon,
  tone,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <span
        aria-hidden
        className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", tone)}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-lg font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
