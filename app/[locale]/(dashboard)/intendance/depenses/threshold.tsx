"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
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
import { thresholdSchema } from "@/lib/validation/finance";
import { setExpenseThreshold } from "../actions";

/** Up to which amount the bursar may spend without asking. */
export function Threshold({ current }: { current: number | null }) {
  const t = useTranslations("intendance.expenses");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const amount = value.trim() === "" ? null : Number(value);
  const valid = thresholdSchema.safeParse(amount).success;

  const save = async () => {
    const ok = await confirm({
      title: t("thresholdConfirm"),
      description:
        amount === null
          ? t("noThreshold")
          : t("threshold", { amount: `${format.number(amount)}\u00a0FCFA` }),
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(setExpenseThreshold(amount));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("thresholdSaved"));
      setOpen(false);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(current === null ? "" : String(current));
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <SlidersHorizontal className="size-4" />
          {t("thresholdSet")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("thresholdTitle")}</DialogTitle>
          <DialogDescription>{t("thresholdHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="threshold">{t("thresholdLabel")}</Label>
          <Input
            id="threshold"
            type="number"
            inputMode="numeric"
            min={0}
            value={value}
            aria-invalid={!valid}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            disabled={isPending || !valid || amount === current}
            onClick={save}
          >
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
