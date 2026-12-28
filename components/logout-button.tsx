"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAttempt } from "@/components/use-attempt";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { logout } from "@/lib/auth/actions";
import { waitingRollCount } from "@/lib/briefcase/class-device";
import { clearBriefcase } from "@/lib/briefcase/device";
import { clearDevice, waitingCount } from "@/lib/lesson-book/device";
import { clearScans, waitingScanCount } from "@/lib/teacher-attendance/device";

export function LogoutButton() {
  const t = useTranslations("auth");
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();
  const attempt = useAttempt();

  const handleClick = async () => {
    const waiting = waitingCount();
    const scans = waitingScanCount();
    const rolls = waitingRollCount();
    const confirmed = await confirm({
      title: t("logoutConfirm.title"),
      description:
        [
          scans > 0 && t("logoutConfirm.scans", { count: scans }),
          rolls > 0 && t("logoutConfirm.rolls", { count: rolls }),
          waiting > 0 && t("logoutConfirm.waiting", { count: waiting }),
        ]
          .filter(Boolean)
          .join(" ") || t("logoutConfirm.description"),
      confirmLabel: t("logoutConfirm.confirm"),
      cancelLabel: t("logoutConfirm.cancel"),
      destructive: true,
    });
    if (!confirmed) return;
    // Nothing of the lesson book, the check-ins or the courses stays for the next person.
    clearDevice();
    clearScans();
    await clearBriefcase();
    startTransition(async () => void (await attempt(logout())));
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("logout")}
      title={t("logout")}
      disabled={isPending}
      onClick={handleClick}
      className="border bg-card text-destructive hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
    >
      {isPending ? (
        <LoaderCircle className="size-[1.15rem] animate-spin" />
      ) : (
        <LogOut className="size-[1.15rem]" />
      )}
    </Button>
  );
}
