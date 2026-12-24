import { getFormatter, getTranslations } from "next-intl/server";
import { Banknote, CircleCheck, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  computeStudentBalance,
  getStudentInstallments,
} from "@/lib/fees";
import { cn } from "@/lib/utils";

type StudentBalance = Awaited<ReturnType<typeof computeStudentBalance>>;
type Installments = Awaited<ReturnType<typeof getStudentInstallments>>;

/** What is left to pay and when, then the payments and the fees they cover. */
export async function FeesView({
  totalDue,
  totalPaid,
  balance,
  schedules,
  payments,
  installments,
}: StudentBalance & { installments: Installments }) {
  const [t, tPlan, format] = await Promise.all([
    getTranslations("portal.fees"),
    getTranslations("installments"),
    getFormatter(),
  ]);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const settled = totalDue > 0 && balance <= 0;
  // Rounded down: 100 % only once everything is paid.
  const percent =
    totalDue > 0 ? Math.min(100, Math.floor((totalPaid / totalDue) * 100)) : 0;

  return (
    <>
      <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h2 className="text-sm font-medium text-muted-foreground">
              {t(balance < 0 ? "credit" : "balance")}
            </h2>
            <p
              className={cn(
                "mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl",
                balance > 0 && "text-warning",
                settled && "text-success"
              )}
            >
              {money(Math.abs(balance))}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {[
              { label: t("totalPaid"), value: totalPaid },
              { label: t("totalDue"), value: totalDue },
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-lg font-bold tracking-tight tabular-nums">
                  {money(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {totalDue > 0 && (
          <div className="flex flex-col gap-2">
            <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-success"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {settled && (
                <CircleCheck aria-hidden className="size-4 text-success" />
              )}
              {settled ? t("settled") : t("paidShare", { percent })}
            </p>
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-6">
          {installments.rows.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{tPlan("title")}</CardTitle>
                {installments.overdueAmount > 0 && (
                  <p className="text-sm font-medium text-destructive">
                    {tPlan("overdueTotal", {
                      amount: money(installments.overdueAmount),
                    })}
                  </p>
                )}
              </CardHeader>
              <CardContent>
                <ol className="flex flex-col divide-y">
                  {installments.rows.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold break-words">
                          {row.label}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {t("dueOn", {
                            // Calendar dates are stored at midnight UTC.
                            date: format.dateTime(row.dueDate, {
                              dateStyle: "long",
                              timeZone: "UTC",
                            }),
                          })}
                        </p>
                      </div>
                      <div className="flex flex-1 items-center justify-between gap-4 sm:justify-end">
                        <Badge
                          variant={row.overdue ? "destructive" : "secondary"}
                          className={cn(
                            "px-3 py-1",
                            row.covered && "bg-success/10 text-success"
                          )}
                        >
                          {tPlan(
                            row.covered
                              ? "paid"
                              : row.overdue
                                ? "overdue"
                                : "upcoming"
                          )}
                        </Badge>
                        <div className="text-right tabular-nums sm:min-w-28">
                          <p className="font-bold tracking-tight">
                            {money(row.amount)}
                          </p>
                          {row.remaining > 0 && row.remaining < row.amount && (
                            <p className="text-xs text-muted-foreground">
                              {t("remaining", { amount: money(row.remaining) })}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("payments")}</CardTitle>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noPayments")}</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {payments.map((p) => {
                    const mobile = p.method === "mobile_money";
                    const Icon = mobile ? Smartphone : Banknote;
                    return (
                      <li
                        key={p.id}
                        className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0 sm:gap-4"
                      >
                        <span
                          aria-hidden
                          className="chip-lavender grid size-10 shrink-0 place-items-center rounded-xl"
                        >
                          <Icon className="size-5" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              {format.dateTime(p.paidAt, {
                                dateStyle: "long",
                                timeZone: "Africa/Douala",
                              })}
                            </p>
                            <p className="mt-0.5 text-xs break-words text-muted-foreground">
                              {t(mobile ? "mobile_money" : "cash")} · {t("receipt")}{" "}
                              {p.receiptNumber}
                            </p>
                          </div>
                          <p className="font-bold tracking-tight tabular-nums">
                            {money(p.amount)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("schedules")}</CardTitle>
          </CardHeader>
          <CardContent>
            {schedules.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noSchedules")}</p>
            ) : (
              <dl className="flex flex-col divide-y text-sm">
                {schedules.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-baseline justify-between gap-4 py-3 first:pt-0"
                  >
                    <dt className="min-w-0 break-words">{s.category}</dt>
                    <dd className="shrink-0 font-semibold tabular-nums">
                      {money(s.amount)}
                    </dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-4 pt-3 font-bold">
                  <dt>{t("totalDue")}</dt>
                  <dd className="shrink-0 tabular-nums">{money(totalDue)}</dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
