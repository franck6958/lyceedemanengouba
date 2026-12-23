"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Smartphone } from "lucide-react";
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
import { initiateMobileMoneyPayment } from "../../fees/actions";

type Tx = {
  id: string;
  amount: number;
  phone: string;
  status: "pending" | "success" | "failed";
  createdAt: string;
};

const money = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;

export function MomoSection({
  studentId,
  schoolYearId,
  enabled,
  transactions,
}: {
  studentId: string;
  schoolYearId: string;
  enabled: boolean;
  transactions: Tx[];
}) {
  const t = useTranslations("momo");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [isPending, startTransition] = useTransition();

  const pay = () => {
    startTransition(async () => {
      const res = await initiateMobileMoneyPayment({
        student_id: studentId,
        school_year_id: schoolYearId,
        amount: Number(amount),
        phone,
      });
      if (res?.error === "not_configured") {
        toast.error(t("notConfigured"));
        return;
      }
      if (res?.error === "initiate_uncertain") {
        toast.warning(t("uncertain"));
        setOpen(false);
        router.refresh();
        return;
      }
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("initiated"));
      setOpen(false);
      setPhone("");
      setAmount("");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        {enabled ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Smartphone className="size-4" />
                {t("pay")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("title")}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="momo-phone">{t("phone")}</Label>
                  <Input
                    id="momo-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="6XXXXXXXX"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="momo-amount">{t("amount")} (FCFA)</Label>
                  <Input
                    id="momo-amount"
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={
                    isPending ||
                    phone.trim().length < 6 ||
                    !amount ||
                    Number(amount) <= 0
                  }
                  onClick={pay}
                >
                  {t("initiate")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : (
          <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>
        )}
      </div>

      {transactions.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("date")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
              <TableHead>{t("phone")}</TableHead>
              <TableHead>{t("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((tx) => (
              <TableRow key={tx.id}>
                <TableCell>{tx.createdAt}</TableCell>
                <TableCell>{money(tx.amount)}</TableCell>
                <TableCell>{tx.phone}</TableCell>
                <TableCell>
                  {tx.status === "success" ? (
                    <Badge variant="secondary">{t("success")}</Badge>
                  ) : tx.status === "failed" ? (
                    <Badge variant="destructive">{t("failed")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("pending")}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
