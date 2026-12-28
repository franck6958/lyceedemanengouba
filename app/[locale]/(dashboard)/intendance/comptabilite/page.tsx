import { getFormatter, getTranslations } from "next-intl/server";
import { Landmark, type LucideIcon, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { schoolToday } from "@/lib/attendance";
import {
  ADMIN_ROLES,
  CASHIER_ROLES,
  FINANCE_ROLES,
  requireFinance,
} from "@/lib/auth/session";
import { chipTone } from "@/lib/chip-tone";
import { bookDay } from "@/lib/finance/book-labels";
import { getCashState } from "@/lib/finance/cash";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { CloseDay } from "./close-day";
import { SetBalances } from "./set-balances";
import { Transfer } from "./transfer";

/** What there is in the cash box and at the bank, and the closing of the days. */
export default async function CashPage() {
  const profile = await requireFinance(...FINANCE_ROLES);
  const { establishmentId } = profile;
  const [t, format, { balances, days, closings }, hasYear] = await Promise.all([
    getTranslations("accounting"),
    getFormatter(),
    getCashState(establishmentId),
    prisma.schoolYear.count({ where: { establishmentId, isCurrent: true } }),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const isCashier = CASHIER_ROLES.includes(profile.role);
  const isOpen = days.length > 0;
  const today = schoolToday();

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("pages.cash")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(isOpen ? "open" : "closed", { date: bookDay(format, today) })}
          </p>
        </div>
        {isOpen && (
          <div className="flex flex-wrap gap-2">
            {isCashier && hasYear > 0 && <Transfer balances={balances} />}
            {isCashier && (
              <CloseDay
                expected={balances.cash}
                days={days.map((day) => ({ day, label: bookDay(format, day) }))}
              />
            )}
            {ADMIN_ROLES.includes(profile.role) && hasYear > 0 && (
              <SetBalances balances={balances} />
            )}
          </div>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Balance icon={Wallet} n={0} label={t("cash")} hint={t("cashHint")} value={money(balances.cash)} />
        <Balance icon={Landmark} n={1} label={t("bank")} hint={t("bankHint")} value={money(balances.bank)} />
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-bold tracking-tight">{t("closings")}</h2>
        {closings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noClosing")}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {closings.map((c) => {
              const gap = c.countedCash - c.expectedCash;
              const day = c.day.toISOString().slice(0, 10);
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-4 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{bookDay(format, c.day)}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("closedBy", {
                        name: c.closedByName,
                        date: format.dateTime(c.createdAt, {
                          dateStyle: "short",
                          timeStyle: "short",
                          timeZone: "Africa/Douala",
                        }),
                      })}
                    </p>
                    {c.note && <p className="mt-1 text-sm wrap-break-word">{c.note}</p>}
                    {/* A file, not a page: the browser opens it. */}
                    <a
                      href={`comptabilite/export?type=journal&format=pdf&from=${day}&to=${day}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-xs font-semibold text-brand-ink hover:underline"
                    >
                      {t("dayPdf")}
                    </a>
                  </div>
                  <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-sm tabular-nums">
                    <dt className="text-muted-foreground">{t("expected")}</dt>
                    <dd className="text-end">{money(c.expectedCash)}</dd>
                    <dt className="text-muted-foreground">{t("counted")}</dt>
                    <dd className="text-end font-semibold">{money(c.countedCash)}</dd>
                    <dt className="text-muted-foreground">{t("gap")}</dt>
                    <dd className="text-end">
                      <Badge variant={gap === 0 ? "secondary" : "destructive"}>
                        {gap > 0 && "+"}
                        {money(gap)}
                      </Badge>
                    </dd>
                    <dt className="text-muted-foreground">{t("bank")}</dt>
                    <dd className="text-end">{money(c.expectedBank)}</dd>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function Balance({
  icon: Icon,
  n,
  label,
  hint,
  value,
}: {
  icon: LucideIcon;
  n: number;
  label: string;
  hint: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-2xl border bg-card p-5 shadow-sm">
      <span
        aria-hidden
        className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", chipTone(n))}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}
