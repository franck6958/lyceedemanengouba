"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { BellRing, Search } from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import type { UnpaidRow } from "@/lib/finance/students";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";
import { remindParents } from "../actions";

const ALL = "all";
const LATE = "late";
/** As many as one call of the action takes. */
const AT_ONCE = 10;

export function UnpaidList({
  rows,
  classes,
  installments,
}: {
  rows: UnpaidRow[];
  classes: { id: string; name: string }[];
  installments: { key: string; label: string; dueDate: Date }[];
}) {
  const t = useTranslations("intendance.unpaid");
  const tFees = useTranslations("fees");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState(ALL);
  const [due, setDue] = useState(LATE);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  const money = (n: number) => `${format.number(n)}\u00a0FCFA`;

  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return rows.flatMap((r) => {
      if (classId !== ALL && r.class?.id !== classId) return [];
      const text = fold(`${r.name} ${r.matricule}`);
      if (!words.every((w) => text.includes(w))) return [];
      const amount =
        due === ALL
          ? r.balance + r.arrears
          : due === LATE
            ? r.late
            : (r.open.find((i) => i.key === due)?.remaining ?? 0);
      return amount > 0 ? [{ ...r, amount }] : [];
    });
  }, [rows, query, classId, due]);
  const { rows: pageItems, toFirstPage, pager } = usePaged(matches);

  // Only those shown, late, and with someone to write to.
  const canRemind = (r: UnpaidRow) => r.late > 0 && r.reachable;
  const available = matches.filter(canRemind);
  const selected = available.filter((r) => chosen.has(r.id));
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    toFirstPage();
  };
  const toggle = (id: string, on: boolean) =>
    setChosen((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const send = async () => {
    const ids = selected.map((r) => r.id);
    const ok = await confirm({
      title: t("confirm", { count: ids.length }),
      description: t("confirmHint"),
      confirmLabel: t("send"),
      icon: BellRing,
    });
    if (!ok) return;
    startTransition(async () => {
      const total = { sent: 0, unreached: 0, skipped: 0 };
      let failed = false;
      for (let n = 0; n < ids.length && !failed; n += AT_ONCE) {
        setProgress(n);
        try {
          const result = await remindParents(ids.slice(n, n + AT_ONCE));
          if ("error" in result) failed = true;
          else {
            total.sent += result.sent;
            total.unreached += result.unreached;
            total.skipped += result.skipped;
          }
        } catch {
          failed = true;
        }
      }
      setProgress(null);
      setChosen(new Set());
      const text = t("result", total);
      if (failed) toast.error(`${t("error")} ${text}`);
      else if (total.sent > 0) toast.success(text);
      else toast.warning(text);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder={tFees("searchStudent")}
            aria-label={tFees("searchStudent")}
            value={query}
            onChange={(e) => change(setQuery)(e.target.value)}
            className="h-11 ps-10"
          />
        </div>
        <Select value={classId} onValueChange={change(setClassId)}>
          <SelectTrigger
            aria-label={tFees("class")}
            className="w-full data-[size=default]:h-11"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{tFees("allClasses")}</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={due} onValueChange={change(setDue)}>
          <SelectTrigger
            aria-label={t("installment")}
            className="w-full data-[size=default]:h-11"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={LATE}>{t("late")}</SelectItem>
            <SelectItem value={ALL}>{t("everything")}</SelectItem>
            {installments.map((i) => (
              <SelectItem key={i.key} value={i.key}>
                {i.label} ·{" "}
                {format.dateTime(i.dueDate, { dateStyle: "medium", timeZone: "UTC" })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-4 shadow-sm">
        <p className="text-sm">
          <span className="text-lg font-bold tabular-nums">
            {money(matches.reduce((sum, r) => sum + r.amount, 0))}
          </span>{" "}
          <span className="text-muted-foreground">
            · {tFees("studentCount", { count: matches.length })}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {available.length > 0 && (
            <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={
                  selected.length === available.length
                    ? true
                    : selected.length > 0
                      ? "indeterminate"
                      : false
                }
                disabled={isPending}
                onCheckedChange={(on) =>
                  setChosen(new Set(on === true ? available.map((r) => r.id) : []))
                }
              />
              {t("selectAll", { count: available.length })}
            </label>
          )}
          <Button disabled={isPending || selected.length === 0} onClick={send}>
            <BellRing className="size-4" />
            {progress === null
              ? t("remind", { count: selected.length })
              : t("progress", { done: progress, total: selected.length })}
          </Button>
        </div>
      </div>

      {pageItems.length === 0 ? (
        <p
          role="status"
          className="rounded-2xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm"
        >
          {rows.length === 0 ? t("none") : tCommon("noResults")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-2xl border bg-card shadow-sm">
          {pageItems.map((r) => (
            <li key={r.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
              <Checkbox
                className="mt-1"
                aria-label={`${t("select")} ${r.name}`}
                checked={chosen.has(r.id) && canRemind(r)}
                disabled={isPending || !canRemind(r)}
                onCheckedChange={(on) => toggle(r.id, on === true)}
              />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/intendance/scolarite/${r.id}`}
                  className="font-semibold wrap-break-word hover:underline"
                >
                  {r.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {r.class?.name ?? tFees("notEnrolled")}
                  {" · "}
                  {r.lastReminder
                    ? t("lastReminder", {
                        date: format.dateTime(r.lastReminder, {
                          dateStyle: "medium",
                          timeZone: "Africa/Douala",
                        }),
                      })
                    : t("neverReminded")}
                </p>
                {!r.reachable && (
                  <p className="text-xs font-medium text-destructive">
                    {t("noContact")}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-end">
                <p
                  className={cn(
                    "font-bold tabular-nums",
                    r.late > 0 && "text-destructive"
                  )}
                >
                  {money(r.amount)}
                </p>
                {r.arrears > 0 && (due === ALL || due === LATE) && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {t("withArrears", { amount: money(r.arrears) })}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {matches.length > 0 && <Pager {...pager} />}
    </div>
  );
}
