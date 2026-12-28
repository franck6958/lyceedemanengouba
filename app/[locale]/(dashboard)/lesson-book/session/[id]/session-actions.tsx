"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import { useRouter } from "@/i18n/navigation";
import { addComment, reviewSessions } from "../../actions";

export function CommentForm({ id }: { id: string }) {
  const t = useTranslations("lessonBook");
  const router = useRouter();
  const [text, setText] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  return (
    <form
      className="mt-3 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await attempt(addComment(id, text));
          if (result === null) return;
          if ("error" in result) {
            toast.error(t(`errors.${result.error}`));
            return;
          }
          setText("");
          router.refresh();
        });
      }}
    >
      <Field label={t("addComment")}>
        <Textarea
          rows={3}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={isPending || !text.trim()}>
        {t("sendComment")}
      </Button>
    </form>
  );
}

/** Visa with an optional remark; sent back only with a reason. */
export function ReviewButtons({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const t = useTranslations("lessonBook");
  const router = useRouter();
  const [remark, setRemark] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const review = (decision: "visaed" | "returned") =>
    startTransition(async () => {
      const result = await attempt(reviewSessions([{ id, version }], decision, remark));
      if (result === null) return;
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      if (result.done === 0) toast.error(t("changedMeanwhile"));
      else toast.success(t(decision === "visaed" ? "visaDone" : "returnDone"));
      setRemark("");
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card shadow-sm p-4">
      <Field label={t("remark")} hint={t("remarkHint")}>
        <Textarea
          rows={2}
          maxLength={1000}
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button disabled={isPending} onClick={() => review("visaed")}>
          <BadgeCheck />
          {t("visa")}
        </Button>
        <Button
          variant="outline"
          disabled={isPending || !remark.trim()}
          onClick={() => review("returned")}
        >
          <Undo2 />
          {t("return")}
        </Button>
      </div>
    </div>
  );
}
