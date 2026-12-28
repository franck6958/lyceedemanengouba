"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { CircleCheck, Hourglass, Info, Plus, TriangleAlert } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { CATEGORIES, type Category } from "@/lib/finance/categories";
import type { RecordedExpense } from "@/lib/finance/expenses";
import { METHODS, type Method } from "@/lib/finance/methods";
import { PROOF_ACCEPT, proofType } from "@/lib/finance/proof";
import { FileError, prepareFile } from "@/lib/prepare-file";
import { expenseSchema, type ExpenseValues } from "@/lib/validation/finance";

type Answer = { expense?: RecordedExpense; error?: string; number?: string };

/** Entered with its proof, read again, then recorded: it cannot be changed. */
export function AddExpense({ threshold }: { threshold: number | null }) {
  const t = useTranslations("intendance.expenses");
  const tPayment = useTranslations("intendance.payment");
  const tFees = useTranslations("portal.fees");
  const tCategories = useTranslations("expenseCategories");
  const tMethods = useTranslations("paymentMethods");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** One for each expense: sending it twice records it once. */
  const [key, setKey] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [review, setReview] = useState<ExpenseValues | null>(null);
  /** Number of the same expense, recorded earlier today. */
  const [similar, setSimilar] = useState<string | null>(null);
  const [done, setDone] = useState<RecordedExpense | null>(null);
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<ExpenseValues>({ resolver: zodResolver(expenseSchema) });
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const changeOpen = (next: boolean) => {
    // The answer is on its way: closing now would hide it.
    if (isPending) return;
    if (next) {
      reset({ beneficiary: "", reason: "", reference: "" });
      setKey(crypto.randomUUID());
      setProof(null);
      setProofError(null);
      setReview(null);
      setSimilar(null);
      setDone(null);
    }
    setOpen(next);
  };

  const fileMessage = (code: string) =>
    code === "file_size" ? t("proofSize") : t("proofType");

  const choose = async (file: File | undefined) => {
    setProof(null);
    setProofError(null);
    if (!file) return;
    if (!proofType(file.name)) {
      setProofError(fileMessage("file_type"));
      return;
    }
    try {
      const { file: light, url } = await prepareFile(file);
      if (url) URL.revokeObjectURL(url);
      setProof(light);
    } catch (error) {
      setProofError(
        fileMessage(error instanceof FileError ? error.code : "file_type")
      );
    }
  };

  const save = (values: ExpenseValues) =>
    startTransition(async () => {
      const form = new FormData();
      form.set(
        "expense",
        JSON.stringify({
          expense: values,
          request_key: key,
          again: similar !== null,
        })
      );
      form.set("proof", proof!);
      let answer: Answer;
      try {
        const response = await fetch("/api/intendance/expenses", {
          method: "POST",
          body: form,
        });
        answer = await response.json();
      } catch {
        // It may have been recorded: the same key makes it safe to try again.
        toast.error(t("noAnswer"));
        return;
      }
      if (answer.expense) {
        setDone(answer.expense);
        router.refresh();
      } else if (answer.error === "similar" && answer.number) {
        setSimilar(answer.number);
      } else if (answer.error?.startsWith("file_")) {
        toast.error(fileMessage(answer.error));
      } else {
        toast.error(
          t(answer.error === "finance_day_closed" ? "dayClosed" : "refused")
        );
      }
    });

  const waits = (amount: number) => threshold === null || amount > threshold;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" />
          {t("add")}
        </Button>
      </DialogTrigger>
      {/* Taller than a small phone. */}
      <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {done.status === "validated" ? (
                  <CircleCheck aria-hidden className="size-5 text-success" />
                ) : (
                  <Hourglass aria-hidden className="size-5 text-brand-ink" />
                )}
                {t(done.status === "validated" ? "recorded" : "sentToAdmin")}
              </DialogTitle>
              <DialogDescription>{done.number}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>{tPayment("close")}</Button>
            </DialogFooter>
          </>
        ) : review ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("confirm")}</DialogTitle>
              <DialogDescription>{tPayment("confirmHint")}</DialogDescription>
            </DialogHeader>
            <dl className="flex flex-col divide-y text-sm">
              {(
                [
                  [t("category"), tCategories(review.category)],
                  [t("beneficiary"), review.beneficiary],
                  [t("reason"), review.reason],
                  [tFees("amount"), money(review.amount)],
                  [tFees("method"), tMethods(review.method)],
                  ...(review.reference
                    ? [[tPayment("reference"), review.reference]]
                    : []),
                  [t("proof"), proof!.name],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-end font-semibold wrap-anywhere tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {similar ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
              >
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {t("similar", { number: similar })}
              </p>
            ) : (
              waits(review.amount) && (
                <p className="flex items-start gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {t("willWait")}
                </p>
              )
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
                {tPayment("back")}
              </Button>
              <Button disabled={isPending} onClick={() => save(review)}>
                {tPayment(
                  isPending ? "saving" : similar ? "saveAgain" : "save"
                )}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("new")}</DialogTitle>
              <DialogDescription>{t("newHint")}</DialogDescription>
            </DialogHeader>
            <form
              noValidate
              onSubmit={(event) => {
                if (!proof && !proofError) setProofError(t("proofNeeded"));
                return handleSubmit((values) => {
                  if (proof) setReview(values);
                })(event);
              }}
              className="flex flex-col gap-4"
            >
              <Choice
                id="expense-category"
                label={t("category")}
                value={getValues("category")}
                options={CATEGORIES.map((c) => [c, tCategories(c)])}
                error={errors.category && tCommon("requiredField")}
                onChange={(v) =>
                  setValue("category", v as Category, { shouldValidate: true })
                }
              />
              <Field
                id="expense-beneficiary"
                label={t("beneficiary")}
                error={errors.beneficiary && tCommon("requiredField")}
              >
                <Input
                  id="expense-beneficiary"
                  maxLength={150}
                  aria-invalid={!!errors.beneficiary}
                  {...register("beneficiary")}
                />
              </Field>
              <Field
                id="expense-reason"
                label={t("reasonHint")}
                error={errors.reason && t("reasonNeeded")}
              >
                <Textarea
                  id="expense-reason"
                  maxLength={500}
                  aria-invalid={!!errors.reason}
                  {...register("reason")}
                />
              </Field>
              <Field
                id="expense-amount"
                label={`${tFees("amount")} (FCFA)`}
                error={errors.amount && tPayment("invalidAmount")}
              >
                <Input
                  id="expense-amount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-invalid={!!errors.amount}
                  {...register("amount", { valueAsNumber: true })}
                />
              </Field>
              <Choice
                id="expense-method"
                label={tFees("method")}
                value={getValues("method")}
                options={METHODS.map((m) => [m, tMethods(m)])}
                error={errors.method && tCommon("requiredField")}
                onChange={(v) =>
                  setValue("method", v as Method, { shouldValidate: true })
                }
              />
              <Field
                id="expense-reference"
                label={tPayment("reference")}
                error={errors.reference && tPayment("referenceNeeded")}
              >
                <Input
                  id="expense-reference"
                  maxLength={100}
                  placeholder={tPayment("referenceHint")}
                  aria-invalid={!!errors.reference}
                  {...register("reference")}
                />
              </Field>
              <Field
                id="expense-proof"
                label={t("proofLabel")}
                error={proofError}
              >
                <Input
                  id="expense-proof"
                  type="file"
                  accept={PROOF_ACCEPT}
                  aria-invalid={!!proofError}
                  onChange={(e) => choose(e.target.files?.[0])}
                />
                {proof && (
                  <p role="status" className="text-xs wrap-anywhere text-muted-foreground">
                    {proof.name}
                  </p>
                )}
              </Field>
              <DialogFooter>
                <Button type="submit">{tPayment("check")}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  error,
  onChange,
}: {
  id: string;
  label: string;
  /** Chosen before the form was read again. */
  value: string | undefined;
  options: [string, string][];
  error?: string | false;
  onChange: (value: string) => void;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <Select defaultValue={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {options.map(([option, text]) => (
            <SelectItem key={option} value={option}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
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
  error?: string | false | null;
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
