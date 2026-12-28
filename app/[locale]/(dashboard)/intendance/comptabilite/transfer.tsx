"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRightLeft } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Balances } from "@/lib/finance/book";
import { transferSchema, type TransferValues } from "@/lib/validation/finance";
import { recordTransfer } from "../actions";
import { Field, Summary, wholeNumber } from "./form-parts";

const EMPTY = { kind: "deposit" as TransferValues["kind"], amount: "", reference: "", reason: "" };

/** Cash taken to the bank or out of it: the school is neither richer nor poorer. */
export function Transfer({ balances }: { balances: Balances }) {
  const t = useTranslations("accounting");
  const tPayment = useTranslations("intendance.payment");
  const tExpenses = useTranslations("intendance.expenses");
  const tFees = useTranslations("portal.fees");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [review, setReview] = useState(false);
  const [isPending, startTransition] = useTransition();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const set = (change: Partial<typeof EMPTY>) => setForm({ ...form, ...change });
  const values = { ...form, amount: wholeNumber(form.amount) ?? 0, request_key: key };
  const valid = transferSchema.safeParse(values).success;
  const available = form.kind === "deposit" ? balances.cash : balances.bank;
  const tooMuch = values.amount > available;

  const save = () =>
    startTransition(async () => {
      let result;
      try {
        result = await recordTransfer(values);
      } catch {
        // It may have been recorded: the same key makes it safe to try again.
        toast.error(t("noAnswer"));
        return;
      }
      if ("error" in result) {
        toast.error(
          result.error === "not_enough"
            ? t("notEnough", { amount: money(result.available ?? 0) })
            : t("error")
        );
        return;
      }
      toast.success(t("movementSaved", { number: result.number }));
      setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        if (next) {
          setKey(crypto.randomUUID());
          setForm(EMPTY);
          setReview(false);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ArrowRightLeft className="size-4" />
          {t("transfer")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {review ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("transferConfirm")}</DialogTitle>
              <DialogDescription>{tPayment("confirmHint")}</DialogDescription>
            </DialogHeader>
            <Summary
              rows={[
                [t("movement"), t(`kinds.${form.kind}`)],
                [tFees("amount"), money(values.amount)],
                [tPayment("reference"), form.reference],
                [tExpenses("reason"), form.reason],
              ]}
            />
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={() => setReview(false)}>
                {tPayment("back")}
              </Button>
              <Button disabled={isPending} onClick={save}>
                {tPayment(isPending ? "saving" : "save")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid && !tooMuch) setReview(true);
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("transfer")}</DialogTitle>
              <DialogDescription>{t("transferHint")}</DialogDescription>
            </DialogHeader>
            <Field id="transfer-kind" label={t("movement")}>
              <Select
                value={form.kind}
                onValueChange={(v) => set({ kind: v as TransferValues["kind"] })}
              >
                <SelectTrigger id="transfer-kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deposit">{t("kinds.deposit")}</SelectItem>
                  <SelectItem value="withdrawal">{t("kinds.withdrawal")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="transfer-amount" label={`${tFees("amount")} (FCFA)`}>
              <Input
                id="transfer-amount"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.amount}
                aria-invalid={tooMuch}
                onChange={(e) => set({ amount: e.target.value })}
              />
              <p className={tooMuch ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
                {t("notEnough", { amount: money(available) })}
              </p>
            </Field>
            <Field id="transfer-reference" label={t("slip")}>
              <Input
                id="transfer-reference"
                maxLength={100}
                value={form.reference}
                onChange={(e) => set({ reference: e.target.value })}
              />
            </Field>
            <Field id="transfer-reason" label={tExpenses("reasonHint")}>
              <Input
                id="transfer-reason"
                maxLength={500}
                value={form.reason}
                onChange={(e) => set({ reason: e.target.value })}
              />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={!valid || tooMuch}>
                {tPayment("check")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
