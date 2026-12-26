"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { Field } from "@/components/lesson-book/ui";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { TEXT_MAX } from "@/lib/validation/teacher-attendance";
import { answerExplanation } from "../actions";

/** Accepts or refuses, with a word to the teacher. */
export function Answer({ id, name }: { id: string; name: string }) {
  const t = useTranslations("teacherAttendance.excuses");
  const [choice, setChoice] = useState<"accept" | "refuse" | null>(null);
  const [isPending, run] = useRun();
  const accepting = choice === "accept";

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        aria-label={t("acceptFor", { name })}
        onClick={() => setChoice("accept")}
      >
        <Check />
        {t("accept")}
      </Button>
      <Button
        variant="outline"
        aria-label={t("refuseFor", { name })}
        onClick={() => setChoice("refuse")}
      >
        <X />
        {t("refuse")}
      </Button>
      <Dialog
        open={choice !== null}
        onOpenChange={(open) => !open && setChoice(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(accepting ? "acceptTitle" : "refuseTitle", { name })}
            </DialogTitle>
            <DialogDescription>{t("refuseHint")}</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const reply = String(new FormData(e.currentTarget).get("reply"));
              run(
                () => answerExplanation({ id, accepted: accepting, reply }),
                t(accepting ? "accepted" : "refused"),
                () => setChoice(null)
              );
            }}
          >
            <Field label={t(accepting ? "replyOptional" : "reply")}>
              <Textarea
                name="reply"
                rows={3}
                maxLength={TEXT_MAX}
                required={!accepting}
              />
            </Field>
            <DialogFooter>
              <Button
                type="submit"
                variant={accepting ? "default" : "destructive"}
                disabled={isPending}
              >
                {t(accepting ? "accept" : "refuse")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
