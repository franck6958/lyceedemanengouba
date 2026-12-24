"use client";

import { type ReactNode, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { Pager } from "@/components/pager";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function AuditControls({
  entityTypes,
  actions,
  entity,
  action,
  page,
  total,
  children,
}: {
  entityTypes: string[];
  actions: string[];
  entity: string;
  action: string;
  page: number;
  total: number;
  /** The table, between the filters and the page numbers. */
  children: ReactNode;
}) {
  const t = useTranslations("audit");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const navigate = (updates: {
    entity?: string;
    action?: string;
    page?: number;
  }) => {
    const next = {
      entity: updates.entity ?? entity,
      action: updates.action ?? action,
      page: updates.page ?? page,
    };
    const params = new URLSearchParams();
    if (next.entity !== "all") params.set("entity", next.entity);
    if (next.action !== "all") params.set("action", next.action);
    if (next.page > 1) params.set("page", String(next.page));
    const qs = params.toString();
    startTransition(() =>
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("entity")}</Label>
          <Select
            value={entity}
            onValueChange={(v) => navigate({ entity: v, page: 1 })}
          >
            <SelectTrigger className="w-44 data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("all")}</SelectItem>
              {entityTypes.map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("action")}</Label>
          <Select
            value={action}
            onValueChange={(v) => navigate({ action: v, page: 1 })}
          >
            <SelectTrigger className="w-44 data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("all")}</SelectItem>
              {actions.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div
        aria-busy={isPending}
        className={cn("transition-opacity", isPending && "opacity-60")}
      >
        {/* Starts the progress line at the top of the screen. */}
        {isPending && <span data-loading hidden />}
        {children}
      </div>

      <Pager
        page={page}
        total={total}
        onChange={(next) => navigate({ page: next })}
      />
    </div>
  );
}
