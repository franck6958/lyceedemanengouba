"use client";

import { useTranslations } from "next-intl";
import { CloudOff } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { CheckInScreen } from "@/components/teacher-attendance/check-in-screen";
import { useMounted } from "@/lib/lesson-book/device";
import { useLastUser } from "@/lib/teacher-attendance/device";

export function OfflineCheckIn() {
  const t = useTranslations("teacherAttendance.checkIn");
  const mounted = useMounted();
  const user = useLastUser();
  if (!mounted) return null;
  if (user) return <CheckInScreen user={user} offline classMode />;
  return (
    <main className="mx-auto w-full max-w-xl p-4">
      <EmptyState icon={CloudOff} title={t("title")} text={t("noUser")} />
    </main>
  );
}
