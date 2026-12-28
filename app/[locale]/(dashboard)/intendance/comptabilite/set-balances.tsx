"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Scale } from "lucide-react";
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
import type { Balances } from "@/lib/finance/book";
import { balancesSchema } from "@/lib/validation/finance";
import { setBalances } from "../actions";
import { Field, Summary, wholeNumber } from "./form-parts";

/** For the administration: what there really is, at the start above all. */
export function SetBalances({ balances }: { balances: Balances }) {
  const t = useTranslations("accounting");
  const tPayment = useTranslations("intendance.payment");
  const tExpenses = useTranslations("intendance.expenses");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [form, setForm] = useState({ cash: "", bank: "", reason: "" });
  const [review, setReview] = useState(false);
  const [isPending, startTransition] = useTransition();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;
  const values = {
    cash: wholeNumber(form.cash) ?? NaN,
    bank: wholeNumber(form.bank) ?? NaN,
    reason: form.reason,
    seen_cash: balances.cash,
    seen_bank: balances.bank,
    request_key: key,
  };
  const valid =
    balancesSchema.safeParse(values).success &&
    (values.cash !== balances.cash || values.bank !== balances.bank);
  const change = (from: number, to: number) => `${money(from)} → ${money(to)}`;

  const save = () =>
    startTransition(async () => {
      let result;
      try {
        result = await setBalances(values);
      } catch {
        toast.error(t("noAnswer"));
        return;
      }
      if ("error" in result) {
        toast.error(t(result.error === "changed" ? "changed" : "error"));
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
          setForm({ cash: String(balances.cash), bank: String(balances.bank), reason: "" });
          setReview(false);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Scale className="size-4" />
          {t("setBalances")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {review ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("setConfirm")}</DialogTitle>
              <DialogDescription>{tPayment("confirmHint")}</DialogDescription>
            </DialogHeader>
            <Summary
              rows={[
                [t("cash"), change(balances.cash, values.cash)],
                [t("bank"), change(balances.bank, values.bank)],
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
              if (valid) setReview(true);
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("setBalances")}</DialogTitle>
              <DialogDescription>{t("setHint")}</DialogDescription>
            </DialogHeader>
            {(["cash", "bank"] as const).map((side) => (
              <Field key={side} id={`real-${side}`} label={t(`${side}Real`)}>
                <Input
                  id={`real-${side}`}
                  type="number"
                  inputMode="numeric"
                  value={form[side]}
                  onChange={(e) => setForm({ ...form, [side]: e.target.value })}
                />
              </Field>
            ))}
            <Field id="real-reason" label={tExpenses("reasonHint")}>
              <Input
                id="real-reason"
                maxLength={500}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={!valid}>
                {tPayment("check")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
