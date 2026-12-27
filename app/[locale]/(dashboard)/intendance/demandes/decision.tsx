"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { decideCancellation } from "../actions";

/** The administration's answer; a refusal says why. */
export function Decision({ requestId }: { requestId: string }) {
  const t = useTranslations("intendance.requests");
  const confirm = useConfirm();
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const id = `note-${requestId}`;

  const decide = async (accept: boolean) => {
    if (!accept && !note.trim()) {
      toast.error(t("noteNeeded"));
      return;
    }
    const ok = await confirm({
      title: t(accept ? "confirmAccept" : "confirmRefuse"),
      description: t(accept ? "acceptHint" : "refuseHint"),
      destructive: accept,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await decideCancellation({
        request_id: requestId,
        accept,
        note: note.trim() || undefined,
      });
      if ("error" in result) {
        toast.error(t(result.error === "answered" ? "answered" : "error"));
        return;
      }
      toast.success(t(accept ? "accepted" : "refused"));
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
          variant="destructive"
          disabled={isPending}
          onClick={() => decide(true)}
        >
          {t("accept")}
        </Button>
      </div>
    </div>
  );
}
