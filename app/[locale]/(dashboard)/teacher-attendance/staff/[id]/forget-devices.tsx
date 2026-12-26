"use client";

import { useTranslations } from "next-intl";
import { Smartphone } from "lucide-react";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import { forgetDevices } from "../../actions";

export function ForgetDevices({ staffId }: { staffId: string }) {
  const t = useTranslations("teacherAttendance.history");
  const [isPending, run] = useRun();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={isPending}
        onClick={() => run(() => forgetDevices(staffId), t("devicesDone"))}
      >
        <Smartphone />
        {t("devices")}
      </Button>
      <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
        {t("devicesHint")}
      </p>
    </div>
  );
}
