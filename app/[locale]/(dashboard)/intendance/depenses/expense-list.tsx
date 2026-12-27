import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Paperclip, Receipt, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { isCategory } from "@/lib/finance/categories";
import type { ExpenseItem } from "@/lib/finance/expenses";
import { isMethod } from "@/lib/finance/methods";
import { cn } from "@/lib/utils";

/** Expenses as recorded: a cancelled one stays, with the entry that cancels it. */
export function ExpenseList({
  expenses,
  action,
  below,
}: {
  expenses: ExpenseItem[];
  action?: (expense: ExpenseItem) => ReactNode;
  /** Under an expense, on the whole width. */
  below?: (expense: ExpenseItem) => ReactNode;
}) {
  const t = useTranslations("intendance.expenses");
  const tCategories = useTranslations("expenseCategories");
  const tMethods = useTranslations("paymentMethods");
  const tFees = useTranslations("portal.fees");
  const format = useFormatter();
  const day = (date: Date) =>
    format.dateTime(date, { dateStyle: "long", timeZone: "Africa/Douala" });

  return (
    <ul className="flex flex-col divide-y">
      {expenses.map((e) => {
        const Icon = e.reverses ? Undo2 : Receipt;
        return (
          <li
            key={e.id}
            className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0"
          >
            <div className="flex items-start gap-3 sm:gap-4">
              <span
                aria-hidden
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl max-sm:hidden",
                  e.reverses
                    ? "bg-destructive/10 text-destructive"
                    : "chip-lavender"
                )}
              >
                <Icon className="size-5" />
              </span>
              <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-break-word">
                    {e.beneficiary}
                  </p>
                  <p className="text-sm wrap-break-word">{e.reason}</p>
                  <p className="mt-0.5 text-xs wrap-break-word text-muted-foreground">
                    {e.reverses
                      ? `${t("cancels", { number: e.reverses.number })} · ${e.number}`
                      : [
                          e.number,
                          isCategory(e.category)
                            ? tCategories(e.category)
                            : e.category,
                          isMethod(e.method) ? tMethods(e.method) : e.method,
                          e.reference,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {day(e.createdAt)} · {e.recordedByName}
                  </p>
                  {e.reversedBy ? (
                    <Badge variant="destructive" className="mt-1.5">
                      {t("cancelled")}
                    </Badge>
                  ) : e.status !== "validated" ? (
                    <Badge
                      variant={e.status === "refused" ? "destructive" : "secondary"}
                      className="mt-1.5"
                    >
                      {t(`status.${e.status}`)}
                    </Badge>
                  ) : (
                    e.cancellations.length > 0 && (
                      <Badge variant="secondary" className="mt-1.5">
                        {tFees("cancellationAsked")}
                      </Badge>
                    )
                  )}
                  {e.decidedAt && (
                    <p className="mt-1 text-xs wrap-break-word text-muted-foreground">
                      {t(e.status === "refused" ? "refusedBy" : "validatedBy", {
                        name: e.decidedByName ?? "—",
                        date: day(e.decidedAt),
                      })}
                      {e.decisionNote && ` ${e.decisionNote}`}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <p
                    className={cn(
                      "font-bold tracking-tight tabular-nums",
                      e.reverses && "text-destructive",
                      (e.reversedBy || e.status === "refused") &&
                        "text-muted-foreground line-through"
                    )}
                  >
                    {format.number(e.amount)}&nbsp;FCFA
                  </p>
                  {e.proofId && (
                    <a
                      href={`/api/intendance/proofs/${e.proofId}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${t("proof")} ${e.number}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                    >
                      <Paperclip aria-hidden className="size-3.5" />
                      {t("proof")}
                    </a>
                  )}
                  {action?.(e)}
                </div>
              </div>
            </div>
            {below?.(e)}
          </li>
        );
      })}
    </ul>
  );
}
