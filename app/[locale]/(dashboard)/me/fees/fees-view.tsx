import { getFormatter, getTranslations } from "next-intl/server";
import { Banknote, CalendarClock, CircleCheck, Smartphone } from "lucide-react";
import { ReceiptLink } from "@/components/receipt-link";
import { RingGauge } from "@/components/ring-gauge";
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

  // Calendar dates are stored at midnight UTC.
  const longDate = (date: Date) =>
    format.dateTime(date, { dateStyle: "long", timeZone: "UTC" });

  // The first installment still to pay, late or not.
  const next = installments.rows.find((row) => !row.covered);
  const settled = totalDue > 0 && balance <= 0;
  // Rounded down: 100 % only once everything is paid.
  const percent =
    totalDue > 0 ? Math.min(100, Math.floor((totalPaid / totalDue) * 100)) : 0;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-wrap items-center gap-5 rounded-2xl bg-hero p-5 text-white shadow-sm sm:gap-8 sm:p-6">
          <RingGauge percent={percent}>
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {percent}&nbsp;%
            </span>
            <span className="text-sm text-white/80">{t("paidLabel")}</span>
          </RingGauge>
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-white/80">
              {t(balance < 0 ? "credit" : "balance")}
            </h2>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
              {money(Math.abs(balance))}
            </p>
            {settled && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                <CircleCheck aria-hidden className="size-4 shrink-0" />
                {t("settled")}
              </p>
            )}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <dl className="grid flex-1 grid-cols-2 content-center divide-x rounded-2xl border bg-card py-4 shadow-sm">
            {[
              { label: t("totalPaid"), value: totalPaid },
              { label: t("totalDue"), value: totalDue },
            ].map(({ label, value }) => (
              <div key={label} className="min-w-0 px-5 sm:px-6">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-lg font-bold tracking-tight tabular-nums">
                  {money(value)}
                </dd>
              </div>
            ))}
          </dl>
          {next && (
            <section
              className={cn(
                "flex flex-1 items-center gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:px-6",
                next.overdue && "border-destructive/40"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-2xl",
                  next.overdue
                    ? "bg-destructive/10 text-destructive"
                    : "chip-lavender"
                )}
              >
                <CalendarClock className="size-5" />
              </span>
              <div className="min-w-0">
                <h2
                  className={cn(
                    "text-sm font-medium",
                    next.overdue ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {t(next.overdue ? "lateInstallment" : "nextInstallment")}
                </h2>
                <p className="text-lg font-bold tracking-tight tabular-nums">
                  {money(next.remaining)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {next.label} · {t("dueOn", { date: longDate(next.dueDate) })}
                </p>
              </div>
            </section>
          )}
        </div>
      </div>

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
                            date: longDate(row.dueDate),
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
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:flex-col sm:items-end">
                            <p className="font-bold tracking-tight tabular-nums">
                              {money(p.amount)}
                            </p>
                            <ReceiptLink
                              paymentId={p.id}
                              number={p.receiptNumber}
                            />
                          </div>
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
