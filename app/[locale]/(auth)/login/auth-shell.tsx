"use client";

import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { BrandPanel } from "./brand-panel";

/** Frame shared by signing in, signing up and the forgotten password. */
export function AuthShell({
  wide,
  children,
}: {
  wide?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  return (
    <main className="min-h-svh lg:grid lg:grid-cols-[1fr_1.05fr]">
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-10 h-1 bg-grad-tri max-md:hidden lg:hidden"
      />
      <BrandPanel />
      <section className="relative flex min-h-svh flex-col overflow-hidden bg-landing px-5 py-6 max-md:bg-none! max-md:px-6 max-md:pt-2 sm:px-8">
        <div className="flex items-center gap-2 max-md:hidden">
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <BrandMark />
            <span className="truncate text-sm font-bold tracking-[-0.03em] min-[400px]:text-base sm:text-lg">
              {t("app.name")}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
          </div>
        </div>
        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col justify-center gap-8 py-8 max-md:py-0",
            wide ? "max-w-[34rem]" : "max-w-[27rem]",
          )}
        >
          {children}
        </div>
        <p className="text-center text-xs text-muted-foreground max-md:hidden">
          {t("app.copyright", { year: String(new Date().getFullYear()) })}
        </p>
      </section>
    </main>
  );
}
