"use client";

import { type ReactNode, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Pager } from "@/components/pager";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { CATEGORIES, EXPENSE_STATUSES } from "@/lib/finance/categories";
import { cn } from "@/lib/utils";

const ALL = "all";

/** The choices are in the address: a page can be reloaded or shared as it is. */
export function ExpenseFilters({
  months,
  page,
  total,
  children,
  ...chosen
}: {
  months: { value: string; label: string }[];
  month: string;
  category: string;
  status: string;
  page: number;
  total: number;
  children: ReactNode;
}) {
  const t = useTranslations("intendance.expenses");
  const tCategories = useTranslations("expenseCategories");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const show = (change: Partial<typeof chosen>, nextPage = 1) => {
    const params = new URLSearchParams(
      Object.entries({ ...chosen, ...change }).filter(([, v]) => v !== ALL)
    );
    if (nextPage > 1) params.set("page", String(nextPage));
    startTransition(() =>
      router.replace(params.size ? `${pathname}?${params}` : pathname, {
        scroll: false,
      })
    );
  };

  const filters = [
    { key: "month" as const, label: t("month"), options: months },
    {
      key: "category" as const,
      label: t("category"),
      options: CATEGORIES.map((c) => ({ value: c, label: tCategories(c) })),
    },
    {
      key: "status" as const,
      label: t("state"),
      options: EXPENSE_STATUSES.map((s) => ({
        value: s,
        label: t(`status.${s}`),
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
        {filters.map(({ key, label, options }) => (
          <div key={key} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`filter-${key}`}>{label}</Label>
            <Select
              value={chosen[key]}
              onValueChange={(value) => show({ [key]: value })}
            >
              <SelectTrigger
                id={`filter-${key}`}
                className="w-full data-[size=default]:h-11"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t(`all.${key}`)}</SelectItem>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>
      <div
        aria-busy={isPending}
        className={cn("transition-opacity", isPending && "opacity-60")}
      >
        {/* Starts the progress line at the top of the screen. */}
        {isPending && <span data-loading hidden />}
        {children}
      </div>
      <Pager page={page} total={total} onChange={(next) => show({}, next)} />
    </div>
  );
}
