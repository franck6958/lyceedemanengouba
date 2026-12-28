"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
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
import { useAttempt } from "@/components/use-attempt";
import type { ReductionItem } from "@/lib/finance/payments";
import { cn } from "@/lib/utils";
import type { ReductionValues } from "@/lib/validation/finance";
import { Panel, PanelEmpty } from "../../../students/[id]/panel";
import { addReduction, withdrawReduction } from "../../actions";

/** Discounts and exemptions: granted by the administration, read by the bursar. */
export function Reductions({
  studentId,
  yearId,
  reductions,
  canManage,
}: {
  studentId: string;
  yearId: string;
  reductions: ReductionItem[];
  canManage: boolean;
}) {
  const t = useTranslations("intendance.reductions");
  const format = useFormatter();
  const confirm = useConfirm();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const withdraw = async (r: ReductionItem) => {
    const ok = await confirm({
      title: `${t("withdraw")} : ${t(r.kind)} (${money(r.amount)})`,
      description: t("withdrawHint"),
      confirmLabel: t("withdraw"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(withdrawReduction(r.id));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
    });
  };

  return (
    <Panel
      title={t("title")}
      action={canManage && <AddReduction studentId={studentId} yearId={yearId} />}
    >
      {reductions.length === 0 ? (
        <PanelEmpty>{t("none")}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y">
          {reductions.map((r) => (
            <li
              key={r.id}
              className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {t(r.kind)}
                  {r.withdrawnAt && (
                    <Badge variant="secondary">{t("withdrawn")}</Badge>
                  )}
                </p>
                <p className="mt-0.5 text-sm wrap-break-word">{r.reason}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.createdByName} ·{" "}
                  {format.dateTime(r.createdAt, {
                    dateStyle: "medium",
                    timeZone: "Africa/Douala",
                  })}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <p
                  className={cn(
                    "font-bold tabular-nums",
                    r.withdrawnAt && "text-muted-foreground line-through"
                  )}
                >
                  {money(r.amount)}
                </p>
                {canManage && !r.withdrawnAt && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => withdraw(r)}
                    className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                  >
                    {t("withdraw")}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AddReduction({ studentId, yearId }: { studentId: string; yearId: string }) {
  const t = useTranslations("intendance.reductions");
  const tFees = useTranslations("fees");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReductionValues["kind"]>("discount");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const value = Number(amount);
  const ready = Number.isInteger(value) && value > 0 && reason.trim().length >= 5;

  const save = async () => {
    const ok = await confirm({
      title: `${t(kind)} : ${format.number(value)}\u00a0FCFA`,
      description: t("confirm"),
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(addReduction({
        student_id: studentId,
        school_year_id: yearId,
        kind,
        amount: value,
        reason,
      }));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t(result.error === "too_much" ? "tooMuch" : "error"));
        return;
      }
      toast.success(t("added"));
      setOpen(false);
      setAmount("");
      setReason("");
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={t("add")}>
          <Plus className="size-4" />
          {tCommon("add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("add")}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) void save();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reduction-kind">{t("kind")}</Label>
            <Select
              value={kind}
              onValueChange={(v) => setKind(v as ReductionValues["kind"])}
            >
              <SelectTrigger id="reduction-kind" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="discount">{t("discount")}</SelectItem>
                <SelectItem value="exemption">{t("exemption")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reduction-amount">{tFees("amount")}</Label>
            <Input
              id="reduction-amount"
              type="number"
              inputMode="numeric"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reduction-reason">{t("reason")}</Label>
            <Input
              id="reduction-reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending || !ready}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
