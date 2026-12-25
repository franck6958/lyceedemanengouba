"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { CloudOff, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PaneMessage } from "../pane-message";

export default function ConversationError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("messages");
  useEffect(() => console.error(error), [error]);
  return (
    <PaneMessage
      icon={CloudOff}
      tone="bg-destructive/10 text-destructive"
      title={t("loadErrorTitle")}
      text={t("loadErrorText")}
      back
    >
      <Button onClick={() => retry()}>
        <RotateCw />
        {t("retry")}
      </Button>
    </PaneMessage>
  );
}
