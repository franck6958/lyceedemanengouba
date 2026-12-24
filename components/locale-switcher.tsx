"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/** Shows the current language; one click moves to the other one. */
export function LocaleSwitcher() {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const { locales } = routing;
  const next =
    locales[(locales.findIndex((l) => l === locale) + 1) % locales.length];
  const label = t("switch");

  return (
    <Button
      variant="ghost"
      size="icon"
      // Browser translation would otherwise rewrite the language code.
      translate="no"
      aria-label={`${locale.toUpperCase()} – ${label}`}
      title={label}
      aria-busy={pending}
      disabled={pending}
      onClick={() =>
        startTransition(() => {
          // Keep the query (selected child, page number...).
          router.replace(`${pathname}${window.location.search}`, {
            locale: next,
          });
        })
      }
      className="border bg-card text-xs font-bold text-brand-ink hover:bg-brand-soft hover:text-brand-ink"
    >
      {locale.toUpperCase()}
    </Button>
  );
}
