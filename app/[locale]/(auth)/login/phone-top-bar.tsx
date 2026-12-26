"use client";

import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Link } from "@/i18n/navigation";

const BACK =
  "-ms-3 grid size-12 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Leads back to `backTo`, or one step back when `onBack` is given. */
export function PhoneTopBar({
  title,
  backTo = "/",
  onBack,
}: {
  title?: string;
  backTo?: "/" | "/login";
  onBack?: () => void;
}) {
  const t = useTranslations("auth");
  return (
    <div className="flex h-16 shrink-0 items-center gap-2 md:hidden">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label={t("back")} className={BACK}>
          <ArrowLeft aria-hidden className="size-6" />
        </button>
      ) : (
        <Link href={backTo} aria-label={t("back")} className={BACK}>
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
      )}
      <p className="min-w-0 flex-1 truncate text-lg font-medium">{title}</p>
      <ThemeToggle />
      <LocaleSwitcher />
    </div>
  );
}
