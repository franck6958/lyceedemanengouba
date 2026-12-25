"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { CloudOff, RotateCw } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function UsersError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("settings.users");
  useEffect(() => console.error(error), [error]);
  return (
    <EmptyState
      icon={CloudOff}
      tone="bg-destructive/10 text-destructive"
      title={t("loadErrorTitle")}
      text={t("loadErrorText")}
    >
      <Button onClick={() => retry()}>
        <RotateCw />
        {t("retry")}
      </Button>
    </EmptyState>
  );
}
