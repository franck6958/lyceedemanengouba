"use client";

import { useTransition } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { handleStudentAlert } from "@/lib/student-alerts-actions";

export function HandleAlertButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("studentAlerts");
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      aria-label={t("handleFor", { name })}
      onClick={() =>
        startTransition(async () => {
          const result = await handleStudentAlert(id).catch(() => null);
          if (result && "success" in result) toast.success(t("handled"));
          else toast.error(t("error"));
        })
      }
    >
      <Check aria-hidden className="size-4" />
      {t("handle")}
    </Button>
  );
}
