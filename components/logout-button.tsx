"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { logout } from "@/lib/auth/actions";

export function LogoutButton() {
  const t = useTranslations("auth");
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();

  const handleClick = async () => {
    const confirmed = await confirm({
      title: t("logoutConfirm.title"),
      description: t("logoutConfirm.description"),
      confirmLabel: t("logoutConfirm.confirm"),
      cancelLabel: t("logoutConfirm.cancel"),
      destructive: true,
      icon: LogOut,
    });
    if (confirmed) startTransition(() => logout());
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("logout")}
      title={t("logout")}
      disabled={isPending}
      onClick={handleClick}
      className="border bg-card text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive md:w-auto md:px-3.5"
    >
      {isPending ? (
        <LoaderCircle className="size-4 animate-spin" />
      ) : (
        <LogOut className="size-4" />
      )}
      <span className="hidden md:inline">{t("logout")}</span>
    </Button>
  );
}
