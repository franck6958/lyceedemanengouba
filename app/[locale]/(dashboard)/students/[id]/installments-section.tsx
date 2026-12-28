"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2, BellRing } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import { cn } from "@/lib/utils";
import type { InstallmentRow } from "@/lib/fees";
import {
  createInstallment,
  deleteInstallment,
} from "../../fees/actions";
import { remindParents } from "../../intendance/actions";
import { Panel, PanelEmpty } from "./panel";

export function InstallmentsSection({
  studentId,
  schoolYearId,
  installments,
  overdueAmount,
}: {
  studentId: string;
  schoolYearId: string;
  installments: InstallmentRow[];
  overdueAmount: number;
}) {
  const t = useTranslations("installments");
  const tUnpaid = useTranslations("intendance.unpaid");
  const tPortal = useTranslations("portal.fees");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const add = () => {
    startTransition(async () => {
      const res = await attempt(createInstallment({
        student_id: studentId,
        school_year_id: schoolYearId,
        label,
        amount: Number(amount),
        due_date: dueDate,
      }));
      if (res === null) return;
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("added"));
      setOpen(false);
      setLabel("");
      setAmount("");
      setDueDate("");
      router.refresh();
    });
  };

  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const remove = async ({ id, label }: InstallmentRow) => {
    const ok = await confirm({
      title: `${tCommon("delete")} : ${label}`,
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await attempt(deleteInstallment(id));
      if (res === null) return;
      if (res?.error) toast.error(t("error"));
      else {
        toast.success(t("deleted"));
        router.refresh();
      }
    });
  };

  const remind = () => {
    startTransition(async () => {
      const res = await attempt(remindParents([studentId]));
      if (res === null) return;
      if ("error" in res) toast.error(t("error"));
      else if (res.sent > 0) toast.success(t("reminded"));
      else toast.error(tUnpaid(res.skipped ? "alreadyReminded" : "notReached"));
    });
  };

  return (
    <Panel
      title={t("title")}
      action={
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus className="size-4" />
                  {tCommon("add")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("add")}</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="inst-label">{t("label")}</Label>
                    <Input
                      id="inst-label"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="inst-amount">{t("amount")} (FCFA)</Label>
                    <Input
                      id="inst-amount"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="inst-due">{t("dueDate")}</Label>
                    <Input
                      id="inst-due"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    disabled={
                      isPending ||
                      !label.trim() ||
                      !amount ||
                      Number(amount) <= 0 ||
                      !dueDate
                    }
                    onClick={add}
                  >
                    {t("add")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
      }
    >
      {overdueAmount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-4 py-3">
          <p className="text-sm font-semibold text-destructive">
            {t("overdueTotal", { amount: money(overdueAmount) })}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={remind}
          >
            <BellRing className="size-4" />
            {t("remind")}
          </Button>
        </div>
      )}
      {installments.length === 0 ? (
        <PanelEmpty>{t("none")}</PanelEmpty>
      ) : (
        <ol className="flex flex-col divide-y">
          {installments.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-2 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-break-word">
                    {row.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {format.dateTime(row.dueDate, {
                      dateStyle: "long",
                      // Calendar dates are stored at midnight UTC.
                      timeZone: "UTC",
                    })}
                  </p>
                </div>
                <div className="flex flex-1 items-center justify-between gap-4 sm:justify-end">
                  <Badge
                    variant={row.overdue ? "destructive" : "secondary"}
                    className={cn(
                      "px-3 py-1",
                      row.covered && "bg-success/10 text-success"
                    )}
                  >
                    {t(
                      row.covered
                        ? "paid"
                        : row.overdue
                          ? "overdue"
                          : "upcoming"
                    )}
                  </Badge>
                  <div className="text-end tabular-nums">
                    <p className="font-bold tracking-tight">
                      {money(row.amount)}
                    </p>
                    {row.remaining > 0 && row.remaining < row.amount && (
                      <p className="text-xs text-muted-foreground">
                        {tPortal("remaining", {
                          amount: money(row.remaining),
                        })}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${tCommon("delete")} : ${row.label}`}
                disabled={isPending}
                onClick={() => remove(row)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
