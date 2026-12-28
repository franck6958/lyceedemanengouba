"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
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
import { useAttempt } from "@/components/use-attempt";
import { createClassInstallments } from "./actions";
import { ClassTargetField, EVERY_CLASS, toTarget } from "./class-target";

/** The same installment for every student of some classes. */
export function ClassInstallmentDialog({
  classes,
  series,
  schoolYearId,
}: {
  classes: { id: string; name: string }[];
  series: string[];
  schoolYearId: string;
}) {
  const t = useTranslations("fees");
  const tPlan = useTranslations("installments");
  const format = useFormatter();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(EVERY_CLASS);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const ready =
    label.trim() !== "" &&
    Number.isInteger(Number(amount)) &&
    Number(amount) > 0 &&
    dueDate !== "";

  const save = async () => {
    const who = target.startsWith("s:")
      ? t("series", { name: target.slice(2) })
      : (classes.find((c) => `c:${c.id}` === target)?.name ?? t("allClasses"));
    const ok = await confirm({
      title: t("installmentConfirm"),
      description: `${label} · ${format.number(Number(amount))}\u00a0FCFA · ${format.dateTime(new Date(dueDate), { dateStyle: "long", timeZone: "UTC" })} · ${who}`,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(createClassInstallments({
        school_year_id: schoolYearId,
        ...toTarget(target),
        label,
        amount: Number(amount),
        due_date: dueDate,
      }));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("installmentAdded", { count: result.count }));
      setOpen(false);
      setLabel("");
      setAmount("");
      setDueDate("");
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CalendarPlus className="size-4" />
          {tPlan("add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tPlan("add")}</DialogTitle>
          <DialogDescription>{t("installmentHint")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) void save();
          }}
          className="flex flex-col gap-4"
        >
          <ClassTargetField
            id="plan-target"
            classes={classes}
            series={series}
            value={target}
            onChange={setTarget}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="plan-label">{tPlan("label")}</Label>
            <Input
              id="plan-label"
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="plan-amount">{t("amount")}</Label>
            <Input
              id="plan-amount"
              type="number"
              inputMode="numeric"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="plan-due">{tPlan("dueDate")}</Label>
            <Input
              id="plan-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending || !ready}>
              {tPlan("add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
