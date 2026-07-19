"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { NAV_GROUP_ORDER, type NavGroup } from "@/lib/nav";
import { navIcon } from "@/components/nav-icons";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export type ShellNavItem = {
  href: string;
  labelKey: string;
  icon: string;
  group: NavGroup;
};

type ShellProps = {
  brand: { name: string; tagline: string };
  user: { email: string; roleKey: string; initials: string };
  items: ShellNavItem[];
  children: React.ReactNode;
};

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandBlock({
  brand,
  onNavigate,
}: {
  brand: ShellProps["brand"];
  onNavigate?: () => void;
}) {
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-xl px-1 py-1 transition-opacity hover:opacity-90"
    >
      <BrandMark className="size-10" />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-bold tracking-tight">{brand.name}</p>
        <p className="truncate text-xs text-sidebar-foreground/60">
          {brand.tagline}
        </p>
      </div>
    </Link>
  );
}

function UserCard({
  user,
  roleLabel,
  onNavigate,
}: {
  user: ShellProps["user"];
  roleLabel: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  return (
    <Link
      href="/account"
      onClick={onNavigate}
      aria-label={t("account.title")}
      className="group flex items-center gap-3 rounded-xl border border-sidebar-border bg-background/40 p-2.5 transition-colors hover:bg-sidebar-accent/60"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-xs font-bold text-primary-foreground shadow-sm ring-1 ring-white/15">
        {user.initials}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-medium text-sidebar-foreground">
          {user.email}
        </p>
        <p className="truncate text-xs text-sidebar-foreground/60">{roleLabel}</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-sidebar-foreground/40 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function NavList({
  items,
  pathname,
  onNavigate,
}: {
  items: ShellNavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const groups = NAV_GROUP_ORDER.filter((g) =>
    items.some((item) => item.group === g)
  );

  return (
    <nav className="flex flex-col gap-5">
      {groups.map((group: NavGroup) => (
        <div key={group} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
            {t(`nav.groups.${group}`)}
          </p>
          {items
            .filter((item) => item.group === group)
            .map((item) => {
              const Icon = navIcon(item.icon);
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group/nav relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground"
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-sidebar-primary" />
                  )}
                  <Icon
                    className={cn(
                      "size-[1.15rem] shrink-0 transition-colors",
                      active
                        ? "text-sidebar-primary"
                        : "text-sidebar-foreground/55 group-hover/nav:text-sidebar-accent-foreground"
                    )}
                  />
                  <span className="truncate">{t(`nav.${item.labelKey}`)}</span>
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}

export function DashboardShell({ brand, user, items, children }: ShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeDrawer = () => setOpen(false);

  // Lock scroll + support Escape while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const roleLabel = t(`roles.${user.roleKey}`);
  const activeItem = items
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const activeLabel = activeItem
    ? t(`nav.${activeItem.labelKey}`)
    : isActive(pathname, "/account")
      ? t("account.title")
      : brand.name;

  return (
    <div className="flex min-h-svh bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar px-3 py-5 lg:flex xl:w-72">
        <BrandBlock brand={brand} />
        <div className="-mr-1 flex-1 overflow-y-auto pr-1">
          <NavList items={items} pathname={pathname} />
        </div>
        <UserCard user={user} roleLabel={roleLabel} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t("common.cancel")}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm animate-in fade-in"
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-6 border-r border-sidebar-border bg-sidebar px-3 py-5 shadow-xl animate-in slide-in-from-left duration-300">
            <div className="flex items-center justify-between">
              <BrandBlock brand={brand} onNavigate={closeDrawer} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("common.cancel")}
                onClick={closeDrawer}
              >
                <X className="size-5" />
              </Button>
            </div>
            <div className="-mr-1 flex-1 overflow-y-auto pr-1">
              <NavList
                items={items}
                pathname={pathname}
                onNavigate={closeDrawer}
              />
            </div>
            <UserCard user={user} roleLabel={roleLabel} onNavigate={closeDrawer} />
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label={t("nav.menu")}
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold sm:text-base">
              {activeLabel}
            </p>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              {roleLabel}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
            <div className="hidden h-6 w-px bg-border sm:block" />
            <LogoutButton />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl animate-in-up">{children}</div>
        </main>
      </div>
    </div>
  );
}
