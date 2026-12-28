"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck, CircleX, Clock, FileCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useAttempt } from "@/components/use-attempt";
import { setPosterConsent } from "@/lib/poster-consent-actions";
import { cn } from "@/lib/utils";

/** The parents' answer, or a way to record the one given on paper. */
export function PaperConsent({
  studentId,
  name,
  consent,
}: {
  studentId: string;
  name: string;
  consent: boolean | null;
}) {
  const t = useTranslations("honourRoll");
  const confirm = useConfirm();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const Icon = consent === null ? Clock : consent ? CircleCheck : CircleX;

  const record = async () => {
    const agreed = await confirm({
      icon: FileCheck,
      title: t("paperTitle", { name }),
      description: t("paperText"),
      confirmLabel: t("paperConfirm"),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await attempt(setPosterConsent(studentId, true));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("accepted"));
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={cn(
          "flex items-center gap-1.5 text-sm font-semibold",
          consent === null
            ? "text-muted-foreground"
            : consent
              ? "text-success"
              : "text-destructive"
        )}
      >
        <Icon aria-hidden className="size-4" />
        {t(
          consent === null ? "waiting" : consent ? "consented" : "notConsented"
        )}
      </span>
      {!consent && (
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          aria-label={`${t("paper")} : ${name}`}
          onClick={record}
        >
          <FileCheck />
          {t("paper")}
        </Button>
      )}
    </div>
  );
}
