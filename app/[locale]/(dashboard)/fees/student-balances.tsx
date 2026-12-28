"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight, Search } from "lucide-react";
import { initialsOf, RowBar, RowTile } from "@/components/row-tile";
import { Pager, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  /** Carried over from earlier years; below zero for an advance. */
  arrears: number;
  matricule: string;
};

const ALL = "all";

const FILTERS = {
  all: () => true,
  overdue: (r: StudentBalanceRow) => r.overdue > 0,
  owing: (r: StudentBalanceRow) => r.balance + r.arrears > 0,
  settled: (r: StudentBalanceRow) => r.totalDue > 0 && r.balance + r.arrears <= 0,
};
type Filter = keyof typeof FILTERS;

/** Paginated on purpose: rendering every student at once takes many seconds. */
export function StudentBalances({
  rows,
  classes,
  inFinance = false,
}: {
  rows: StudentBalanceRow[];
  classes: { id: string; name: string }[];
  /** Opens the student's record of the bursar's space, not the school's. */
  inFinance?: boolean;
}) {
  const t = useTranslations("fees");
  const tCommon = useTranslations("common");
  const tColumns = useTranslations("columns");
  const format = useFormatter();
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState(ALL);
  const [filter, setFilter] = useState<Filter>("all");

  const found = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return rows.filter(
      (r) =>
        (classId === ALL || r.class?.id === classId) &&
        words.every((w) => fold(`${r.name} ${r.matricule}`).includes(w))
    );
  }, [rows, query, classId]);
  const matches = found.filter(FILTERS[filter]);

  const { rows: pageItems, toFirstPage, pager } = usePaged(matches);
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder={t("searchStudent")}
            aria-label={t("searchStudent")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              toFirstPage();
            }}
            className="h-11 ps-10"
          />
        </div>
        <Select
          value={classId}
          onValueChange={(value) => {
            setClassId(value);
            toFirstPage();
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
              toFirstPage();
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
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead>{tColumns("student")}</TableHead>
              <TableHead className="w-56 max-lg:hidden">{t("class")}</TableHead>
              <TableHead className="w-72 max-md:hidden">{tColumns("paid")}</TableHead>
              <TableHead className="w-44 text-end max-md:w-36">
                {t("balance")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageItems.map((r) => {
              const settled = FILTERS.settled(r);
              const percent =
                r.totalDue > 0
                  ? Math.min(100, Math.floor((r.totalPaid / r.totalDue) * 100))
                  : 0;
              const className = r.class?.name ?? t("notEnrolled");
              const paid = (
                <>
                  <RowBar percent={percent} />
                  <span className="mt-1.5 block text-xs text-muted-foreground tabular-nums">
                    {t("paidOf", {
                      paid: money(r.totalPaid),
                      due: money(r.totalDue),
                    })}
                  </span>
                </>
              );
              return (
                <TableRow key={r.id} className="relative">
                  <TableCell className="whitespace-normal">
                    <Link
                      href={
                        inFinance
                          ? `/intendance/scolarite/${r.id}`
                          : `/students/${r.id}?tab=fees`
                      }
                      className="flex items-center gap-3 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                    >
                      <RowTile
                        tone={r.overdue > 0 ? "red" : settled ? "green" : "violet"}
                        className="max-md:hidden"
                      >
                        {initialsOf(r.name)}
                      </RowTile>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold wrap-break-word">
                          {r.name}
                        </span>
                        <span className="block text-xs text-muted-foreground lg:hidden">
                          {className}
                        </span>
                      </span>
                      <span className="text-muted-foreground max-md:hidden">
                        <LinkPending>
                          <ChevronRight aria-hidden className="size-4" />
                        </LinkPending>
                      </span>
                    </Link>
                    <span className="mt-2 block md:hidden">{paid}</span>
                  </TableCell>
                  <TableCell className="whitespace-normal max-lg:hidden">
                    {className}
                  </TableCell>
                  <TableCell className="whitespace-normal max-md:hidden">
                    {paid}
                  </TableCell>
                  <TableCell className="text-end whitespace-normal">
                    <span className="flex flex-col items-end gap-1">
                      {settled && r.balance === 0 && r.arrears === 0 ? (
                        <Badge className="bg-success/10 text-success">
                          {t("settled")}
                        </Badge>
                      ) : (
                        <>
                          {r.balance < 0 && (
                            <span className="text-xs text-muted-foreground">
                              {t("credit")}
                            </span>
                          )}
                          <span
                            className={cn(
                              "font-bold whitespace-nowrap tabular-nums",
                              r.balance < 0 && "text-success"
                            )}
                          >
                            {money(Math.abs(r.balance))}
                          </span>
                        </>
                      )}
                      {r.arrears !== 0 && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {t(r.arrears > 0 ? "arrears" : "arrearsCredit", {
                            amount: money(Math.abs(r.arrears)),
                          })}
                        </span>
                      )}
                      {r.overdue > 0 && (
                        <span className="text-xs font-medium text-destructive tabular-nums">
                          {t("overdueAmount", { amount: money(r.overdue) })}
                        </span>
                      )}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {matches.length > 0 && <Pager {...pager} />}
    </div>
  );
}
