"use client";

import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, usePathname } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function AuditControls({
  entityTypes,
  actions,
  entity,
  action,
  page,
  totalPages,
}: {
  entityTypes: string[];
  actions: string[];
  entity: string;
  action: string;
  page: number;
  totalPages: number;
}) {
  const t = useTranslations("audit");
  const tc = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();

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
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("entity")}</Label>
          <Select
            value={entity}
            onValueChange={(v) => navigate({ entity: v, page: 1 })}
          >
            <SelectTrigger className="w-44">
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
            <SelectTrigger className="w-44">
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

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => navigate({ page: page - 1 })}
        >
          <ChevronLeft className="size-4" />
          {tc("previous")}
        </Button>
        <span className="text-sm text-muted-foreground">
          {tc("pageOf", { page, total: totalPages })}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => navigate({ page: page + 1 })}
        >
          {tc("next")}
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
