"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LinkPending } from "@/components/link-pending";
import { Link } from "@/i18n/navigation";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";

export type StudentBalanceRow = {
  id: string;
  name: string;
  /** Null when the student is not enrolled this year. */
  class: { id: string; name: string } | null;
  totalDue: number;
  totalPaid: number;
  balance: number;
  overdue: number;
};

const PAGE_SIZE = 25;
const ALL = "all";

const FILTERS = {
  all: () => true,
  overdue: (r: StudentBalanceRow) => r.overdue > 0,
  owing: (r: StudentBalanceRow) => r.balance > 0,
  settled: (r: StudentBalanceRow) => r.totalDue > 0 && r.balance <= 0,
};
type Filter = keyof typeof FILTERS;

/** Paginated on purpose: rendering every student at once takes many seconds. */
export function StudentBalances({
  rows,
  classes,
}: {
  rows: StudentBalanceRow[];
  classes: { id: string; name: string }[];
}) {
  const t = useTranslations("fees");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState(ALL);
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);

  const found = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return rows.filter(
      (r) =>
        (classId === ALL || r.class?.id === classId) &&
        words.every((w) => fold(r.name).includes(w))
    );
  }, [rows, query, classId]);
  const matches = found.filter(FILTERS[filter]);

  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = matches.slice(start, start + PAGE_SIZE);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder={t("searchStudent")}
            aria-label={t("searchStudent")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="h-11 pl-10"
          />
        </div>
        <Select
          value={classId}
          onValueChange={(value) => {
            setClassId(value);
            setPage(1);
          }}
        >
          <SelectTrigger
            aria-label={t("class")}
            className="w-full data-[size=default]:h-11 sm:w-56"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("allClasses")}</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div role="group" aria-label={t("status")} className="flex flex-wrap gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => {
              setFilter(id);
              setPage(1);
            }}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
              filter === id
                ? "border-primary/65 bg-brand-soft text-brand-ink"
                : "bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            {t(`filters.${id}`)}
            <span className="text-xs font-medium tabular-nums opacity-75">
              {format.number(found.filter(FILTERS[id]).length)}
            </span>
          </button>
        ))}
      </div>

      {pageItems.length === 0 ? (
        <p
          role="status"
          className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm"
        >
          {rows.length === 0 ? t("noStudents") : tCommon("noResults")}
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {pageItems.map((r) => {
            const settled = FILTERS.settled(r);
            const percent =
              r.totalDue > 0
                ? Math.min(100, Math.floor((r.totalPaid / r.totalDue) * 100))
                : 0;
            return (
              <li key={r.id}>
                <Link
                  href={`/students/${r.id}?tab=fees`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-brand-soft sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_11rem_1rem]"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold wrap-break-word">
                      {r.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {r.class?.name ?? t("notEnrolled")}
                    </span>
                  </span>
                  <span className="flex flex-col gap-1.5 max-md:order-last max-md:col-span-2">
                    <span
                      aria-hidden
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <span
                        className="block h-full rounded-full bg-success"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t("paidOf", {
                        paid: money(r.totalPaid),
                        due: money(r.totalDue),
                      })}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1 text-right">
                    {settled && r.balance === 0 ? (
                      <Badge className="bg-success/10 px-3 py-1 text-success">
                        {t("settled")}
                      </Badge>
                    ) : (
                      <>
                        <span className="text-xs text-muted-foreground">
                          {t(r.balance < 0 ? "credit" : "balance")}
                        </span>
                        <span
                          className={cn(
                            "text-sm font-bold whitespace-nowrap tabular-nums",
                            r.balance < 0 && "text-success"
                          )}
                        >
                          {money(Math.abs(r.balance))}
                        </span>
                      </>
                    )}
                    {r.overdue > 0 && (
                      <span className="text-xs font-medium text-destructive tabular-nums">
                        {t("overdueAmount", { amount: money(r.overdue) })}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground max-md:hidden">
                    <LinkPending>
                      <ChevronRight aria-hidden className="size-4" />
                    </LinkPending>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            {tCommon("pageOf", { page: safePage, total: totalPages })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setPage(safePage - 1)}
              disabled={safePage <= 1}
            >
              <ChevronLeft className="size-4" />
              {tCommon("previous")}
            </Button>
            <Button
              variant="outline"
              onClick={() => setPage(safePage + 1)}
              disabled={safePage >= totalPages}
            >
              {tCommon("next")}
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
