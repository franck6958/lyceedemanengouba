"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import { requestCancellation } from "./actions";

/** A mistake is not corrected here: the administration is asked to cancel it. */
export function AskCancellation({
  kind,
  entry,
}: {
  kind: "payment" | "expense";
  entry: { id: string; number: string; amount: number };
}) {
  const t = useTranslations("intendance.cancel");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const id = `reason-${entry.id}`;

  const send = () =>
    startTransition(async () => {
      const result = await attempt(requestCancellation({
        [`${kind}_id`]: entry.id,
        reason,
      }));
      if (result === null) return;
      if ("error" in result) {
        toast.error(
          t(result.error === "finance_already_asked" ? "alreadyAsked" : "error")
        );
        return;
      }
      toast.success(t("sent"));
      setOpen(false);
      setReason("");
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs text-muted-foreground"
          aria-label={`${t("ask")} ${entry.number}`}
        >
          {t("ask")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {entry.number} · {format.number(entry.amount)}&nbsp;FCFA.{" "}
            {t("hint")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={id}>{t("reason")}</Label>
          <Textarea
            id={id}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            disabled={isPending || reason.trim().length < 5}
            onClick={send}
          >
            {t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
