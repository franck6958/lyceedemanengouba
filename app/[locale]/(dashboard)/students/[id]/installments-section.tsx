"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createInstallment,
  deleteInstallment,
  remindOverdue,
} from "../../fees/actions";

type Row = {
  id: string;
  label: string;
  amount: number;
  dueDate: string;
  covered: boolean;
  overdue: boolean;
};

const money = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;

export function InstallmentsSection({
  studentId,
  schoolYearId,
  installments,
  overdueAmount,
  canManage,
}: {
  studentId: string;
  schoolYearId: string;
  installments: Row[];
  overdueAmount: number;
  canManage: boolean;
}) {
  const t = useTranslations("installments");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isPending, startTransition] = useTransition();

  const add = () => {
    startTransition(async () => {
      const res = await createInstallment({
        student_id: studentId,
        school_year_id: schoolYearId,
        label,
        amount: Number(amount),
        due_date: dueDate,
      });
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

  const remove = (id: string) => {
    startTransition(async () => {
      const res = await deleteInstallment(id);
      if (res?.error) toast.error(t("error"));
      else router.refresh();
    });
  };

  const remind = () => {
    startTransition(async () => {
      const res = await remindOverdue(studentId, schoolYearId);
      if (res?.error === "no_overdue") toast.error(t("noOverdue"));
      else if (res?.error) toast.error(t("error"));
      else toast.success(t("reminded"));
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {overdueAmount > 0 ? (
          <p className="text-sm font-medium text-destructive">
            {t("overdueTotal", { amount: money(overdueAmount) })}
          </p>
        ) : (
          <span />
        )}
        {canManage && (
          <div className="flex gap-2">
            {overdueAmount > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={remind}
              >
                <BellRing className="size-4" />
                {t("remind")}
              </Button>
            )}
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="size-4" />
                  {t("add")}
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
          </div>
        )}
      </div>

      {installments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("label")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
              <TableHead>{t("dueDate")}</TableHead>
              <TableHead>{t("status")}</TableHead>
              {canManage && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {installments.map((inst) => (
              <TableRow key={inst.id}>
                <TableCell>{inst.label}</TableCell>
                <TableCell>{money(inst.amount)}</TableCell>
                <TableCell>{inst.dueDate}</TableCell>
                <TableCell>
                  {inst.covered ? (
                    <Badge variant="secondary">{t("paid")}</Badge>
                  ) : inst.overdue ? (
                    <Badge variant="destructive">{t("overdue")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("upcoming")}</Badge>
                  )}
                </TableCell>
                {canManage && (
                  <TableCell>
                    <button
                      type="button"
                      aria-label={t("error")}
                      onClick={() => remove(inst.id)}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
