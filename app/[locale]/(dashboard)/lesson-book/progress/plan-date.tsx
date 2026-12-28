"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { useAttempt } from "@/components/use-attempt";
import { planLesson } from "../actions";

/** The class's own date for a lesson; emptied, the syllabus's comes back. */
export function PlanDate({
  classId,
  lessonId,
  date,
}: {
  classId: string;
  lessonId: string;
  date: string;
}) {
  const t = useTranslations("lessonBook");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  return (
    <Input
      // The server's answer replaces what was typed.
      key={date}
      type="date"
      aria-label={t("planned")}
      defaultValue={date}
      disabled={isPending}
      onBlur={(e) => {
        const next = e.target.value;
        if (next === date) return;
        startTransition(async () => {
          const result = await attempt(planLesson(classId, lessonId, next));
          if (result === null) return;
          if ("error" in result) toast.error(t(`errors.${result.error}`));
          else toast.success(t("dateSaved"));
        });
      }}
    />
  );
}
