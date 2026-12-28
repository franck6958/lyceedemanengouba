"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { CalendarCheck, CalendarPlus, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useAttempt } from "@/components/use-attempt";
import { setCurrentSchoolYear } from "../../settings/establishment/actions";
import { copyClasses, createNextYear } from "./actions";

export function CreateYear({ label }: { label: string }) {
  const t = useTranslations("nextYear");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      className="self-start"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await attempt(createNextYear());
          if (result === null) return;
          if ("error" in result) toast.error(t("error"));
          else toast.success(t("yearCreated", { year: label }));
        })
      }
    >
      <CalendarPlus />
      {t("createYear", { year: label })}
    </Button>
  );
}

export function CopyClasses({
  fromYearId,
  count,
}: {
  fromYearId: string;
  count: number;
}) {
  const t = useTranslations("nextYear");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      className="self-start"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await attempt(copyClasses(fromYearId));
          if (result === null) return;
          if ("error" in result) toast.error(t("error"));
          else toast.success(t("classesCopied", { count: result.count }));
        })
      }
    >
      <Copy />
      {t("copyClasses", { count })}
    </Button>
  );
}

export function StartYear({
  yearId,
  label,
  undecided,
}: {
  yearId: string;
  label: string;
  undecided: number;
}) {
  const t = useTranslations("nextYear");
  const confirm = useConfirm();
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const start = async () => {
    const agreed = await confirm({
      icon: CalendarCheck,
      title: t("startTitle", { year: label }),
      description: `${t("startText")}${undecided > 0 ? ` ${t("startUndecided", { count: undecided })}` : ""}`,
      confirmLabel: t("startConfirm"),
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await attempt(setCurrentSchoolYear(yearId));
      if (result === null) return;
      if ("error" in result) toast.error(t("error"));
      else toast.success(t("started", { year: label }));
    });
  };
  return (
    <Button
      variant="outline"
      className="self-start"
      disabled={isPending}
      onClick={start}
    >
      <CalendarCheck />
      {t("startYear", { year: label })}
    </Button>
  );
}
