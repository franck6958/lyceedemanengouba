"use client";

import { useTranslations } from "next-intl";
import { CloudOff } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function LessonBookError({ reset }: { reset: () => void }) {
  const t = useTranslations("lessonBook");
  return (
    <EmptyState icon={CloudOff} title={t("loadErrorTitle")} text={t("loadError")}>
      <Button onClick={reset}>{t("retry")}</Button>
    </EmptyState>
  );
}
