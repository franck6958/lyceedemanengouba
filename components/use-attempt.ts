"use client";

import { useCallback } from "react";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

/**
 * Calls the server, and says so when no answer comes: `null` then. Left alone,
 * the error would replace the whole page, and with it what was typed.
 */
export function useAttempt() {
  const t = useTranslations("common.noAnswer");
  return useCallback(
    async <T>(answer: Promise<T>): Promise<T | null> => {
      try {
        return await answer;
      } catch (error) {
        // Going to another page is told through an error too.
        unstable_rethrow(error);
        toast.error(t("title"), { description: t("text"), duration: 10_000 });
        return null;
      }
    },
    [t]
  );
}
