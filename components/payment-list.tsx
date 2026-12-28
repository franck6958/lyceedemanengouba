import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Banknote,
  FileText,
  Landmark,
  type LucideIcon,
  Smartphone,
  Undo2,
} from "lucide-react";
import { ReceiptLink } from "@/components/receipt-link";
import { Badge } from "@/components/ui/badge";
import { isMethod, type Method } from "@/lib/finance/methods";
import type { PaymentItem } from "@/lib/finance/payments";
import { cn } from "@/lib/utils";

const ICONS: Record<Method, LucideIcon> = {
  cash: Banknote,
  mobile_money: Smartphone,
  bank: Landmark,
  cheque: FileText,
};

/** Payments as recorded: a cancelled one stays, with the entry that cancels it. */
export function PaymentList({
  payments,
  yearId,
  action,
}: {
  payments: PaymentItem[];
  /** Payments for another year say which one. */
  yearId?: string;
  action?: (payment: PaymentItem) => ReactNode;
}) {
  const t = useTranslations("portal.fees");
  const tMethods = useTranslations("paymentMethods");
  const format = useFormatter();

  return (
    <ul className="flex flex-col divide-y">
      {payments.map((p) => {
        const method = isMethod(p.method) ? p.method : "cash";
        const Icon = p.reverses ? Undo2 : ICONS[method];
        return (
          <li
            key={p.id}
            className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0 sm:gap-4"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl",
                p.reverses ? "bg-destructive/10 text-destructive" : "chip-lavender"
              )}
            >
              <Icon className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {format.dateTime(p.paidAt, {
                    dateStyle: "long",
                    timeZone: "Africa/Douala",
                  })}
                </p>
                <p className="mt-0.5 text-xs wrap-break-word text-muted-foreground">
                  {p.reverses
                    ? `${t("cancels", { receipt: p.reverses.receiptNumber })} · ${p.receiptNumber}`
                    : `${tMethods(method)} · ${t("receipt")} ${p.receiptNumber}`}
                  {p.reference && !p.reverses && ` · ${p.reference}`}
                </p>
                {yearId && p.schoolYear.id !== yearId && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("forYear", { year: p.schoolYear.label })}
                  </p>
                )}
                {p.reversedBy ? (
                  <Badge variant="destructive" className="mt-1.5">
                    {t("cancelled")}
                  </Badge>
                ) : (
                  p.cancellations.length > 0 && (
                    <Badge variant="secondary" className="mt-1.5">
                      {t("cancellationAsked")}
                    </Badge>
                  )
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <p
                  className={cn(
                    "font-bold tracking-tight tabular-nums",
                    p.reverses && "text-destructive",
                    p.reversedBy && "text-muted-foreground line-through"
                  )}
                >
                  {format.number(p.amount)}&nbsp;FCFA
                </p>
                {!p.reverses && (
                  <ReceiptLink paymentId={p.id} number={p.receiptNumber} />
                )}
                {action?.(p)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
