"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

export type AttendanceError =
  | "invalid" | "forbidden" | "own" | "off" | "not_found" | "too_early"
  | "note_required" | "settled" | "changed" | "busy" | "period" | "past"
  | "proof" | "proof_required" | "no_staff" | "reply_required"
  | "room_exists" | "unauthenticated" | "network";

/** Runs an action and says how it went. */
export function useRun() {
  const t = useTranslations("teacherAttendance.errors");
  const [isPending, startTransition] = useTransition();
  const run = (
    action: () => Promise<{ ok: true } | { error: AttendanceError }>,
    success: string,
    then?: () => void
  ) =>
    startTransition(async () => {
      const result = await action().catch(() => ({ error: "network" as const }));
      if ("error" in result) {
        toast.error(t(result.error));
        return;
      }
      toast.success(success);
      then?.();
    });
  return [isPending, run] as const;
}
