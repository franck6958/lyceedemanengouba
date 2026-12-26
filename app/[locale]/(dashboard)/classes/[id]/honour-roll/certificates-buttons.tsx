"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BadgeCheck, LoaderCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { sendPendingHonours, validateGrades } from "../../honour-actions";
import { periodName } from "@/lib/names";

export function ValidateGradesButton({
  classId,
  termId,
  className,
  termName,
  missing,
}: {
  classId: string;
  termId: string;
  className: string;
  termName: string;
  /** Subjects without any grade, as a list to read; empty when none. */
  missing: string;
}) {
  const t = useTranslations("honourCertificates");
  const locale = useLocale();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();

  const handleClick = async () => {
    const confirmed = await confirm({
      title: t("validateTitle", { name: className, term: periodName(termName, locale) }),
      description: missing
        ? `${t("missingGrades", { subjects: missing })} ${t("validateText")}`
        : t("validateText"),
      confirmLabel: t("validateConfirm"),
      icon: BadgeCheck,
    });
    if (!confirmed) return;
    startTransition(async () => {
      try {
        const result = await validateGrades(classId, termId);
        if ("error" in result) {
          toast.error(t(result.error === "no_stamps" ? "noStamps" : "error"));
        } else {
          toast.success(t("validated", { count: result.count }));
        }
      } catch {
        toast.error(t("error"));
      }
    });
  };

  return (
    <Button disabled={isPending} onClick={handleClick}>
      {isPending ? <LoaderCircle className="animate-spin" /> : <BadgeCheck />}
      {t("validate")}
    </Button>
  );
}

export function SendPendingButton({
  classId,
  termId,
  count,
}: {
  classId: string;
  termId: string;
  count: number;
}) {
  const t = useTranslations("honourCertificates");
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          try {
            const result = await sendPendingHonours(classId, termId);
            toast.success(t("resent", { count: result.count }));
          } catch {
            toast.error(t("error"));
          }
        })
      }
    >
      {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
      {t("sendPending", { count })}
    </Button>
  );
}
