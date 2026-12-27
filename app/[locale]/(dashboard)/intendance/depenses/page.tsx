import { getFormatter, getTranslations } from "next-intl/server";
import { PortalEmpty } from "@/components/portal-empty";
import { schoolToday } from "@/lib/attendance";
import {
  ADMIN_ROLES,
  CASHIER_ROLES,
  FINANCE_ROLES,
  requireFinance,
} from "@/lib/auth/session";
import { isCategory, isExpenseStatus } from "@/lib/finance/categories";
import { getExpenses } from "@/lib/finance/expenses";
import { addMonths, isMonth } from "@/lib/month";
import { prisma } from "@/lib/prisma";
import { AskCancellation } from "../ask-cancellation";
import { AddExpense } from "./add-expense";
import { ExpenseFilters } from "./expense-filters";
import { ExpenseList } from "./expense-list";
import { Threshold } from "./threshold";

const MONTHS = 12;

/** What the school spent, with the proof of each expense. */
export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireFinance(...FINANCE_ROLES);
  const { establishmentId } = profile;
  const sp = await searchParams;
  const one = (key: string) => (typeof sp[key] === "string" ? sp[key] : "");
  const month = isMonth(one("month")) ? one("month") : undefined;
  const category = isCategory(one("category")) ? one("category") : undefined;
  const status = isExpenseStatus(one("status")) ? one("status") : undefined;
  const asked = Math.max(1, Math.min(100_000, parseInt(one("page"), 10) || 1));

  const [t, format, school, year, result] = await Promise.all([
    getTranslations("intendance"),
    getFormatter(),
    prisma.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: { expenseThreshold: true },
    }),
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { id: true },
    }),
    getExpenses(
      establishmentId,
      {
        month,
        category: category as Parameters<typeof getExpenses>[1]["category"],
        status: status as Parameters<typeof getExpenses>[1]["status"],
      },
      asked
    ),
  ]);
  const { items, total, page, amount } = result;
  const threshold = school.expenseThreshold;
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const thisMonth = schoolToday().slice(0, 7);
  const months = Array.from({ length: MONTHS }, (_, i) =>
    addMonths(thisMonth, -i)
  );
  if (month && !months.includes(month)) months.push(month);
  const canPay = CASHIER_ROLES.includes(profile.role);

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("pages.expenses")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {threshold === null
              ? t("expenses.noThreshold")
              : t("expenses.threshold", { amount: money(threshold) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ADMIN_ROLES.includes(profile.role) && (
            <Threshold current={threshold} />
          )}
          {canPay && year && <AddExpense threshold={threshold} />}
        </div>
      </section>
      <ExpenseFilters
        months={months.map((value) => ({
          value,
          label: format.dateTime(new Date(`${value}-01`), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }),
        }))}
        month={month ?? "all"}
        category={category ?? "all"}
        status={status ?? "all"}
        page={page}
        total={total}
      >
        {items.length === 0 ? (
          <PortalEmpty message={t("expenses.none")} />
        ) : (
          <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-sm">
            <p className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-4 text-sm text-muted-foreground">
              {t("expenses.sum")}
              <strong className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                {money(amount)}
              </strong>
            </p>
            <ExpenseList
              expenses={items}
              action={(e) =>
                canPay &&
                e.status === "validated" &&
                !e.reverses &&
                !e.reversedBy &&
                e.cancellations.length === 0 && (
                  <AskCancellation
                    kind="expense"
                    entry={{ id: e.id, number: e.number, amount: e.amount }}
                  />
                )
              }
            />
          </div>
        )}
      </ExpenseFilters>
    </>
  );
}
