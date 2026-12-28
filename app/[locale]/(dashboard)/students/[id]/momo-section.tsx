"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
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
import { cn } from "@/lib/utils";
import { initiateMobileMoneyPayment } from "../../fees/actions";
import { Panel, PanelEmpty } from "./panel";

export type MomoItem = {
  id: string;
  amount: number;
  phone: string;
  status: "pending" | "success" | "failed";
  createdAt: Date;
};

export function MomoSection({
  studentId,
  schoolYearId,
  enabled,
  transactions,
}: {
  studentId: string;
  schoolYearId: string;
  enabled: boolean;
  transactions: MomoItem[];
}) {
  const t = useTranslations("momo");
  const format = useFormatter();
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
      }).catch(() => null);
      if (res === null) {
        // Without an answer, the parent may have been asked to pay already.
        toast.warning(t("uncertain"));
        setOpen(false);
        return;
      }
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
    <Panel
      title={t("title")}
      action={
        enabled && (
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
        )
      }
    >
      {transactions.length === 0 ? (
        <PanelEmpty>{t("none")}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y">
          {transactions.map((tx) => (
            <li
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold"><bdi dir="ltr">{tx.phone}</bdi></p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {format.dateTime(tx.createdAt, {
                    dateStyle: "long",
                    timeZone: "Africa/Douala",
                  })}
                </p>
              </div>
              <div className="flex flex-1 items-center justify-between gap-4 sm:justify-end">
                <Badge
                  variant={tx.status === "failed" ? "destructive" : "secondary"}
                  className={cn(
                    "px-3 py-1",
                    tx.status === "success" && "bg-success/10 text-success"
                  )}
                >
                  {t(tx.status)}
                </Badge>
                <p className="font-bold tracking-tight tabular-nums">
                  {format.number(tx.amount)}&nbsp;FCFA
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
