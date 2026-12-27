"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Banknote, CircleCheck, Plus, Smartphone } from "lucide-react";
import { ReceiptLink } from "@/components/receipt-link";
import { RingGauge } from "@/components/ring-gauge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { paymentSchema, type PaymentValues } from "@/lib/validation/fees";
import { recordPayment } from "../../fees/actions";
import { Panel, PanelEmpty } from "./panel";

/** What the student has paid and still owes this year. */
export function FeesSummary({
  totalDue,
  totalPaid,
}: {
  totalDue: number;
  totalPaid: number;
}) {
  const t = useTranslations("portal.fees");
  const format = useFormatter();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const balance = totalDue - totalPaid;
  // Rounded down: 100 % only once everything is paid.
  const percent =
    totalDue > 0 ? Math.min(100, Math.floor((totalPaid / totalDue) * 100)) : 0;

  return (
    <section className="flex flex-wrap items-center gap-x-8 gap-y-5 rounded-2xl bg-hero p-5 text-white shadow-sm sm:p-6">
      <RingGauge percent={percent}>
        <span className="text-3xl font-bold tracking-tight tabular-nums">
          {percent}&nbsp;%
        </span>
        <span className="text-sm text-white/80">{t("paidLabel")}</span>
      </RingGauge>
      <div className="min-w-0 flex-1 basis-32">
        <h2 className="text-sm font-medium text-white/80">
          {t(balance < 0 ? "credit" : "balance")}
        </h2>
        <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
          {money(Math.abs(balance))}
        </p>
        {totalDue > 0 && balance <= 0 && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
            <CircleCheck aria-hidden className="size-4 shrink-0" />
            {t("settled")}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 max-sm:w-full max-sm:border-t max-sm:border-white/20 max-sm:pt-4">
        {[
          { label: t("totalPaid"), value: totalPaid },
          { label: t("totalDue"), value: totalDue },
        ].map(({ label, value }) => (
          <div key={label}>
            <dt className="text-sm text-white/80">{label}</dt>
            <dd className="mt-0.5 font-bold tracking-tight tabular-nums sm:text-lg">
              {money(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export type PaymentItem = {
  id: string;
  amount: number;
  method: string;
  receiptNumber: string;
  reference: string | null;
  paidAt: Date;
};

export function PaymentsSection({
  studentId,
  schoolYearId,
  canAdd,
  payments,
}: {
  studentId: string;
  schoolYearId: string;
  canAdd: boolean;
  payments: PaymentItem[];
}) {
  const t = useTranslations("portal.fees");
  const format = useFormatter();

  return (
    <Panel
      title={t("payments")}
      action={
        canAdd && <AddPayment studentId={studentId} schoolYearId={schoolYearId} />
      }
    >
      {payments.length === 0 ? (
        <PanelEmpty>{t("noPayments")}</PanelEmpty>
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
                <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {format.dateTime(p.paidAt, {
                        dateStyle: "long",
                        timeZone: "Africa/Douala",
                      })}
                    </p>
                    <p className="mt-0.5 text-xs wrap-break-word text-muted-foreground">
                      {t(mobile ? "mobile_money" : "cash")} · {t("receipt")} {p.receiptNumber}
                      {p.reference && ` · ${p.reference}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <p className="font-bold tracking-tight tabular-nums">
                      {format.number(p.amount)}&nbsp;FCFA
                    </p>
                    <ReceiptLink paymentId={p.id} number={p.receiptNumber} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function AddPayment({
  studentId,
  schoolYearId,
}: {
  studentId: string;
  schoolYearId: string;
}) {
  const t = useTranslations("studentRecord");
  const tFees = useTranslations("fees");
  const tPortal = useTranslations("portal.fees");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const defaults = { student_id: studentId, school_year_id: schoolYearId };
  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: defaults,
  });

  const changeOpen = (next: boolean) => {
    // The method shown starts empty again: so must the one that is kept.
    if (next) reset(defaults);
    setOpen(next);
  };

  const onSubmit = (values: PaymentValues) =>
    startTransition(async () => {
      const result = await recordPayment(values);
      if (result.error) {
        toast.error(tFees("error"));
        return;
      }
      toast.success(
        t("paymentAdded", { receipt: result.receiptNumber ?? "" })
      );
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" />
          {t("addPayment")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("newPayment")}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-amount">{tFees("amount")}</Label>
            <Input
              id="payment-amount"
              type="number"
              inputMode="numeric"
              min={1}
              aria-invalid={!!errors.amount}
              {...register("amount", { valueAsNumber: true })}
            />
            {errors.amount && (
              <p className="text-sm text-destructive">{t("invalidAmount")}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-method">{tPortal("method")}</Label>
            <Select
              onValueChange={(v) =>
                setValue("method", v as PaymentValues["method"], {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger
                id="payment-method"
                className="w-full"
                aria-invalid={!!errors.method}
              >
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">{tPortal("cash")}</SelectItem>
                <SelectItem value="mobile_money">
                  {tPortal("mobile_money")}
                </SelectItem>
              </SelectContent>
            </Select>
            {errors.method && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-reference">{t("paymentReference")}</Label>
            <Input id="payment-reference" {...register("reference")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
