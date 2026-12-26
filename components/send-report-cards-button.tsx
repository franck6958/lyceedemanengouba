"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { sendClassReportCards } from "@/app/[locale]/(dashboard)/classes/report-card-actions";
import { periodName } from "@/lib/names";

export function SendReportCardsButton({
  classId,
  className,
  term,
  alreadySent,
}: {
  classId: string;
  className: string;
  term: { id: string; name: string };
  alreadySent: boolean;
}) {
  const t = useTranslations("classReportCards.send");
  const locale = useLocale();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();

  const handleClick = async () => {
    const confirmed = await confirm({
      title: t("title", { term: periodName(term.name, locale) }),
      description: t(alreadySent ? "descriptionAgain" : "description", {
        name: className,
      }),
      confirmLabel: t("confirm"),
      icon: Send,
    });
    if (!confirmed) return;
    startTransition(async () => {
      try {
        const result = await sendClassReportCards(classId, term.id);
        if ("error" in result) {
          toast.error(t(result.error === "no_parent" ? "noParent" : "error"));
          return;
        }
        toast.success(t("success", { count: result.sent }), {
          description:
            result.withoutParent > 0
              ? t("withoutParent", { count: result.withoutParent })
              : undefined,
        });
      } catch {
        toast.error(t("error"));
      }
    });
  };

  return (
    <Button size="sm" disabled={isPending} onClick={handleClick}>
      {isPending ? (
        <LoaderCircle className="size-4 animate-spin" />
      ) : (
        <Send className="size-4" />
      )}
      {t(isPending ? "sending" : alreadySent ? "again" : "button")}
    </Button>
  );
}
