"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { CircleCheck, Plus, Printer, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { METHODS, type Method } from "@/lib/finance/methods";
import { paymentSchema, type PaymentValues } from "@/lib/validation/finance";
import { recordPayment } from "../../actions";

type Year = { id: string; label: string; balance: number };
type Done = { id: string; receiptNumber: string };

/** Entered, read again, then recorded: a recorded payment cannot be changed. */
export function AddPayment({
  studentId,
  studentName,
  years,
}: {
  studentId: string;
  studentName: string;
  years: Year[];
}) {
  const t = useTranslations("intendance.payment");
  const tFees = useTranslations("fees");
  const tPortal = useTranslations("portal.fees");
  const tMethods = useTranslations("paymentMethods");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  /** One for each payment: sending it twice records it once. */
  const [key, setKey] = useState("");
  const [review, setReview] = useState<PaymentValues | null>(null);
  /** Receipt of the same payment, recorded earlier today. */
  const [similar, setSimilar] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [isPending, startTransition] = useTransition();
  const defaults = {
    student_id: studentId,
    school_year_id: years[0].id,
    reference: "",
  };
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
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const changeOpen = (next: boolean) => {
    // The answer is on its way: closing now would hide it.
    if (isPending) return;
    if (next) {
      reset(defaults);
      setKey(crypto.randomUUID());
      setReview(null);
      setSimilar(null);
      setDone(null);
    }
    setOpen(next);
  };

  const save = (values: PaymentValues) =>
    startTransition(async () => {
      let result;
      try {
        result = await recordPayment({
          payment: values,
          request_key: key,
          again: similar !== null,
        });
      } catch {
        // It may have been recorded: the same key makes it safe to try again.
        toast.error(t("noAnswer"));
        return;
      }
      if ("payment" in result && result.payment) {
        setDone(result.payment);
      } else if ("receiptNumber" in result && result.receiptNumber) {
        setSimilar(result.receiptNumber);
      } else {
        toast.error(
          t(result.error === "finance_day_closed" ? "dayClosed" : "refused")
        );
      }
    });

  const yearOf = (id: string) => years.find((y) => y.id === id)!;
  const left = review && yearOf(review.school_year_id).balance - review.amount;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" />
          {t("add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CircleCheck aria-hidden className="size-5 text-success" />
                {t("recorded")}
              </DialogTitle>
              <DialogDescription>
                {tPortal("receipt")} {done.receiptNumber}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("close")}
              </Button>
              <Button asChild>
                <a href={`/receipts/${done.id}`} target="_blank" rel="noreferrer">
                  <Printer className="size-4" />
                  {t("print")}
                </a>
              </Button>
            </DialogFooter>
          </>
        ) : review ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("confirm")}</DialogTitle>
              <DialogDescription>{t("confirmHint")}</DialogDescription>
            </DialogHeader>
            <dl className="flex flex-col divide-y text-sm">
              {(
                [
                  [t("student"), studentName],
                  [t("yearLabel"), yearOf(review.school_year_id).label],
                  [tPortal("amount"), money(review.amount)],
                  [tPortal("method"), tMethods(review.method)],
                  ...(review.reference
                    ? [[t("reference"), review.reference]]
                    : []),
                  left! < 0
                    ? [tPortal("credit"), money(-left!)]
                    : [t("leftAfter"), money(left!)],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-end font-semibold wrap-break-word tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {(similar || left! < 0) && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
              >
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {similar ? t("similar", { receipt: similar }) : t("tooMuch")}
              </p>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setReview(null);
                  setSimilar(null);
                }}
              >
                {t("back")}
              </Button>
              <Button disabled={isPending} onClick={() => save(review)}>
                {t(isPending ? "saving" : similar ? "saveAgain" : "save")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("new")}</DialogTitle>
              <DialogDescription>{studentName}</DialogDescription>
            </DialogHeader>
            <form
              noValidate
              onSubmit={handleSubmit(setReview)}
              className="flex flex-col gap-4"
            >
              {years.length > 1 && (
                <Field id="payment-year" label={t("yearLabel")}>
                  <Select
                    defaultValue={years[0].id}
                    onValueChange={(v) => setValue("school_year_id", v)}
                  >
                    <SelectTrigger id="payment-year" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((y) => (
                        <SelectItem key={y.id} value={y.id}>
                          {y.label} · {money(y.balance)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field
                id="payment-amount"
                label={tFees("amount")}
                error={errors.amount && t("invalidAmount")}
              >
                <Input
                  id="payment-amount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-invalid={!!errors.amount}
                  {...register("amount", { valueAsNumber: true })}
                />
              </Field>
              <Field
                id="payment-method"
                label={tPortal("method")}
                error={errors.method && tCommon("requiredField")}
              >
                <Select
                  onValueChange={(v) =>
                    setValue("method", v as Method, { shouldValidate: true })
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
                    {METHODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {tMethods(m)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field
                id="payment-reference"
                label={t("reference")}
                error={errors.reference && t("referenceNeeded")}
              >
                <Input
                  id="payment-reference"
                  maxLength={100}
                  placeholder={t("referenceHint")}
                  aria-invalid={!!errors.reference}
                  {...register("reference")}
                />
              </Field>
              <DialogFooter>
                <Button type="submit">{t("check")}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | false;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
