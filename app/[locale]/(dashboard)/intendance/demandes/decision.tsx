"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttempt } from "@/components/use-attempt";
import { decideCancellation, decideExpense } from "../actions";

/** The administration's answer, to a cancellation or to an expense above the
 *  threshold; a refusal says why. */
export function Decision({
  kind,
  requestId,
}: {
  kind: "cancellation" | "expense";
  requestId: string;
}) {
  const t = useTranslations("intendance.requests");
  const tExpense = useTranslations("intendance.expenseDecision");
  const confirm = useConfirm();
  const [note, setNote] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const id = `note-${requestId}`;
  const isExpense = kind === "expense";
  const say = (
    key:
      | "accept"
      | "confirmAccept"
      | "confirmRefuse"
      | "acceptHint"
      | "refuseHint"
      | "accepted"
      | "refused"
  ) => (isExpense ? tExpense(key) : t(key));

  const decide = async (accept: boolean) => {
    if (!accept && !note.trim()) {
      toast.error(t("noteNeeded"));
      return;
    }
    const ok = await confirm({
      title: say(accept ? "confirmAccept" : "confirmRefuse"),
      description: say(accept ? "acceptHint" : "refuseHint"),
      destructive: accept && !isExpense,
    });
    if (!ok) return;
    startTransition(async () => {
      const answer = isExpense ? decideExpense : decideCancellation;
      const result = await attempt(answer({
        request_id: requestId,
        accept,
        note: note.trim() || undefined,
      }));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t(result.error === "answered" ? "answered" : "error"));
        return;
      }
      toast.success(say(accept ? "accepted" : "refused"));
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{t("note")}</Label>
        <Input
          id={id}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={isPending} onClick={() => decide(false)}>
          {t("refuse")}
        </Button>
        <Button
          variant={isExpense ? "default" : "destructive"}
          disabled={isPending}
          onClick={() => decide(true)}
        >
          {say("accept")}
        </Button>
      </div>
    </div>
  );
}
