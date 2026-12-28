"use client";

import { useTranslations } from "next-intl";
import { LinkPending } from "@/components/link-pending";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const HOME = "/intendance/comptabilite";
const PAGES = [
  { id: "cash", href: HOME },
  { id: "journal", href: `${HOME}/journal` },
  { id: "report", href: `${HOME}/bilan` },
] as const;

export function AccountingNav() {
  const t = useTranslations("accounting.pages");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="flex gap-6 border-b">
      {PAGES.map(({ id, href }) => {
        const active = pathname === href;
        return (
          <Link
            key={id}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors",
              active
                ? "border-brand-ink text-brand-ink"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t(id)}
            <LinkPending>{null}</LinkPending>
          </Link>
        );
      })}
    </nav>
  );
}
