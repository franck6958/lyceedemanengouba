"use client";

import { ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/** On the first page of those whose account opens the whole school. */
export function SecondStepReminder() {
  const t = useTranslations("secondStep");
  const path = usePathname();
  if (path !== "/dashboard" && path !== "/intendance") return null;
  return (
    <Link
      href="/account#second-step"
      className="mb-6 flex items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <ShieldAlert aria-hidden className="size-5 shrink-0 text-warning" />
      <span>
        <span className="block font-semibold">{t("reminderTitle")}</span>
        <span className="block text-muted-foreground">{t("reminderText")}</span>
      </span>
    </Link>
  );
}
