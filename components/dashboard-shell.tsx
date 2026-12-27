"use client";

import { useEffect, useState } from "react";
import { BookOpenText, Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { chipTone } from "@/lib/chip-tone";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
import { NAV_GROUP_ORDER, type NavGroup } from "@/lib/nav";
import { PHONE_NAV, PhoneNavItem, phoneNavLink } from "@/components/phone-nav-item";
import { navIcon } from "@/components/nav-icons";
import { BrandMark } from "@/components/brand-mark";
import { GlobalSearch } from "@/components/global-search";
import { LinkPending } from "@/components/link-pending";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export type ShellNavItem = {
  href: string;
  labelKey: string;
  icon: string;
  group: NavGroup;
  /** Number of things waiting there; hidden when 0. */
  badge: number;
  /** Put online or changed in the last 48 hours. */
  updated: boolean;
};

type ShellProps = {
  brand: { name: string; tagline: string };
  user: {
    name: string;
    email: string;
    roleKey: string;
    initials: string;
    photoUrl: string | null;
  };
  items: ShellNavItem[];
  /** Extra control shown first on the right of the header. */
  headerAction?: React.ReactNode;
  /** Staff can also search students, classes and colleagues. */
  searchRecords: boolean;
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
      className="flex items-center gap-2.5 rounded-xl py-1 transition-opacity hover:opacity-90"
    >
      <BrandMark className="h-12" />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-[0.95rem] font-bold leading-tight tracking-[-0.03em]">{brand.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {brand.tagline}
        </p>
      </div>
    </Link>
  );
}

function AccountLink({
  user,
  roleLabel,
}: {
  user: ShellProps["user"];
  roleLabel: string;
}) {
  const t = useTranslations();
  return (
    <Link
      href="/account"
      aria-label={t("account.title")}
      title={user.email}
      className="-mx-1 flex shrink-0 items-center gap-3 rounded-2xl p-1 outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <UserAvatar
        photoUrl={user.photoUrl}
        initials={user.initials}
        className="size-10 rounded-full text-xs"
      />
      <span className="hidden min-w-0 leading-tight xl:block">
        <span className="block max-w-44 truncate text-sm font-bold">
          {user.name}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {roleLabel}
        </span>
      </span>
    </Link>
  );
}

function BottomNav({
  items,
  pathname,
}: {
  items: ShellNavItem[];
  pathname: string;
}) {
  const t = useTranslations();
  return (
    <nav
      aria-label={t("nav.menu")}
      className={cn(PHONE_NAV, "lg:hidden")}
    >
      {items.slice(0, 5).map((item) => {
        const Icon = navIcon(item.icon);
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={phoneNavLink(active)}
          >
            <PhoneNavItem
              active={active}
              label={
                t.has(`nav.short.${item.labelKey}`)
                  ? t(`nav.short.${item.labelKey}`)
                  : t(`nav.${item.labelKey}`)
              }
            >
              <LinkPending>
                <Icon aria-hidden />
              </LinkPending>
            </PhoneNavItem>
          </Link>
        );
      })}
    </nav>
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
          <p className="eyebrow px-3 pb-1.5 text-[0.68rem]">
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
                    "flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-medium outline-none transition-all focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active
                      ? "bg-grad-nav text-white shadow-[0_10px_24px_-12px_rgb(124_92_220/80%)] dark:text-[#140f22]"
                      : "text-muted-foreground hover:bg-brand-soft hover:text-foreground"
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-lg",
                      active
                        ? "bg-white/25 dark:bg-black/15"
                        : chipTone(items.indexOf(item))
                    )}
                  >
                    <LinkPending><Icon className="size-[0.95rem]" /></LinkPending>
                  </span>
                  <span className="truncate">{t(`nav.${item.labelKey}`)}</span>
                  {item.updated && (
                    <span
                      className={cn(
                        "ms-auto shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-bold whitespace-nowrap",
                        active
                          ? "bg-white text-[#5b3fb0]"
                          : "bg-brand-soft text-brand-ink"
                      )}
                    >
                      {t("nav.updated")}
                    </span>
                  )}
                  {item.badge > 0 && (
                    <span className="ms-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}

/** Opens apart, so that the page being filled in stays where it is. */
function GuideLink() {
  const t = useTranslations("guide");
  return (
    <Link
      href="/guide"
      target="_blank"
      className="flex min-h-11 items-center gap-3 rounded-2xl border px-3 py-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-brand-soft hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <BookOpenText aria-hidden className="mx-1.5 size-[1.1rem] shrink-0 text-primary" />
      <span className="truncate">{t("link")}</span>
    </Link>
  );
}

export function DashboardShell({
  brand,
  user,
  items,
  headerAction,
  searchRecords,
  children,
}: ShellProps) {
  const t = useTranslations();
  const address = usePathname();
  // Every sign-in arrives at /dashboard; those who have no such page are shown
  // their first one there.
  const pathname =
    address === "/dashboard" && !items.some((item) => item.href === address)
      ? (items[0]?.href ?? address)
      : address;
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
      <div aria-hidden className="page-progress bg-grad-tri" />
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-6 border-e border-sidebar-border bg-sidebar px-4 pb-5 pt-7 lg:flex xl:w-[17rem]">
        <BrandBlock brand={brand} />
        <div className="-me-1 flex-1 overflow-y-auto pe-1">
          <NavList items={items} pathname={pathname} />
        </div>
        <GuideLink />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t("common.cancel")}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-[#1e1b4b]/40 backdrop-blur-xs animate-in fade-in"
          />
          <aside className="absolute inset-y-0 start-0 flex w-72 max-w-[85%] flex-col gap-6 border-e border-sidebar-border bg-sidebar px-4 pb-5 pt-7 shadow-xl animate-in slide-in-from-left rtl:slide-in-from-right duration-300">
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
            <div className="-me-1 flex-1 overflow-y-auto pe-1">
              <NavList
                items={items}
                pathname={pathname}
                onNavigate={closeDrawer}
              />
            </div>
            <GuideLink />
            <div className="sm:hidden">
              <LocaleSwitcher />
            </div>
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Opaque: the page scrolls underneath. The line is a shadow, so that it
            takes no room from the bar. */}
        <header className="sticky top-0 z-30 flex h-20 items-center gap-3 bg-background px-4 pt-1 shadow-[0_1px_0_var(--border),0_8px_16px_-14px_rgb(30_27_75/0.35)] sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 lg:hidden"
            aria-label={t("nav.menu")}
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold tracking-tight sm:text-lg">
              {activeLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2 [&>*]:shrink-0">
            {headerAction}
            <ThemeToggle />
            <div className="hidden sm:block">
              <LocaleSwitcher />
            </div>
            <GlobalSearch
              pages={[
                ...items.map(({ href, labelKey, icon }) => ({
                  href,
                  icon,
                  label: t(`nav.${labelKey}`),
                })),
                {
                  href: "/account",
                  icon: "settingsUsers",
                  label: t("account.title"),
                },
              ]}
              searchRecords={searchRecords}
            />
            <AccountLink user={user} roleLabel={roleLabel} />
            <LogoutButton />
          </div>
        </header>
        <main className="flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-10">
          <div className="mx-auto w-full max-w-7xl page-stage">{children}</div>
        </main>
      </div>

      <BottomNav items={items} pathname={pathname} />
    </div>
  );
}
