"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { answerExcuse } from "@/lib/absence-excuses-actions";
import { EXCUSE_MAX_LENGTH } from "@/lib/validation/absence-excuse";

export function ExcuseAnswer({ id, name }: { id: string; name: string }) {
  const t = useTranslations("discipline.excuses");
  const [refusing, setRefusing] = useState(false);
  const [reply, setReply] = useState("");
  const [isPending, startTransition] = useTransition();

  const answer = (accepted: boolean) =>
    startTransition(async () => {
      const result = await answerExcuse({
        id,
        accepted,
        reply: accepted ? undefined : reply,
      }).catch(() => ({ error: "invalid" as const }));
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      toast.success(t(accepted ? "accepted" : "refused"));
      setRefusing(false);
    });

  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        disabled={isPending}
        aria-label={t("acceptFor", { name })}
        onClick={() => answer(true)}
      >
        <Check />
        {t("accept")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        aria-label={t("refuseFor", { name })}
        onClick={() => setRefusing(true)}
      >
        <X />
        {t("refuse")}
      </Button>
      <Dialog open={refusing} onOpenChange={setRefusing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("refuseTitle", { name })}</DialogTitle>
            <DialogDescription>{t("refuseHint")}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              answer(false);
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`reply-${id}`}>{t("reply")}</Label>
              <Textarea
                id={`reply-${id}`}
                rows={3}
                maxLength={EXCUSE_MAX_LENGTH}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={isPending}>
                {t("confirmRefuse")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
