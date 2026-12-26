"use client";

import { useTransition } from "react";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LANGUAGE_NAMES, routing, type AppLocale } from "@/i18n/routing";

/** Shows the current language; opens the list of the others. */
export function LocaleSwitcher() {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const label = t("switch");

  const choose = (next: AppLocale) => {
    if (next === locale) return;
    // Messages are sent in the last language chosen by the person signed in;
    // the page changes language even if this could not be saved.
    fetch("/api/language", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
    startTransition(() => {
      // Keep the query (selected child, page number...).
      router.replace(`${pathname}${window.location.search}`, { locale: next });
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          // Browser translation would otherwise rewrite the language code.
          translate="no"
          aria-label={`${locale.toUpperCase()} – ${label}`}
          title={label}
          aria-busy={pending}
          disabled={pending}
          className="border bg-card text-xs font-bold text-brand-ink hover:bg-brand-soft hover:text-brand-ink"
        >
          {locale.toUpperCase()}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" translate="no" className="min-w-44">
        {routing.locales.map((l) => (
          <DropdownMenuItem
            key={l}
            lang={l}
            aria-current={l === locale || undefined}
            onSelect={() => choose(l)}
            className="min-h-11 gap-3 px-3 text-base sm:min-h-10 sm:text-sm"
          >
            <span aria-hidden className="w-6 text-xs font-bold text-brand-ink">
              {l.toUpperCase()}
            </span>
            <span className={l === locale ? "font-semibold" : undefined}>
              {LANGUAGE_NAMES[l]}
            </span>
            {l === locale && (
              <Check aria-hidden className="ms-auto size-4 text-brand-ink" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
