"use client";

import { useTranslations } from "next-intl";
import {
  BookOpenText,
  ClipboardList,
  HandCoins,
  LayoutDashboard,
  Receipt,
  Send,
  TriangleAlert,
} from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const PAGES = [
  { id: "home", href: "/intendance", icon: LayoutDashboard },
  { id: "students", href: "/intendance/scolarite", icon: HandCoins },
  { id: "unpaid", href: "/intendance/impayes", icon: TriangleAlert },
  { id: "notices", href: "/intendance/rappels", icon: Send },
  { id: "expenses", href: "/intendance/depenses", icon: Receipt },
  { id: "accounting", href: "/intendance/comptabilite", icon: BookOpenText },
  { id: "requests", href: "/intendance/demandes", icon: ClipboardList },
] as const;

export function FinanceNav({ waiting }: { waiting: number }) {
  const t = useTranslations("intendance.pages");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("label")}
      className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 shadow-sm sm:flex sm:flex-wrap sm:self-start"
    >
      {PAGES.map(({ id, href, icon: Icon }) => {
        // Just after signing in, the address is still that of the other homes.
        const active =
          id === "home"
            ? pathname === href || pathname === "/dashboard"
            : pathname.startsWith(href);
        return (
          <Link
            key={id}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors sm:px-4",
              active
                ? "bg-brand-soft text-brand-ink"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LinkPending>
              <Icon aria-hidden className="size-4 shrink-0" />
            </LinkPending>
            {t(id)}
            {id === "requests" && waiting > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-destructive px-1.5 text-xs font-bold text-white tabular-nums">
                {waiting}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
