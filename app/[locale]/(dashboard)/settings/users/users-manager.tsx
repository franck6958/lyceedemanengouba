"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { RotateCcw, SearchX, Unlink, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { SortableHead, type SortState } from "@/components/sortable-head";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { UserRole } from "@/lib/generated/prisma/client";
import { fold } from "@/lib/fold";
import { PAGE_SIZE } from "@/lib/page-size";
import { cn } from "@/lib/utils";
import { RelinkDialog } from "./relink-dialog";
import type {
  GuardianOption,
  StaffOption,
  StudentOption,
  UserRow,
} from "./types";
import { useErrorMessage } from "./use-error-message";
import { UserActions } from "./user-actions";
import {
  accountName,
  UserIdentity,
  UserLink,
  UserRoles,
  UserStatus,
} from "./user-parts";
import { manageableRoles, needsRecord, RoleIcon, rolesInUse } from "./user-roles";

const ALL = "all";
const COLUMNS = ["user", "role", "link"] as const;
type Column = (typeof COLUMNS)[number];

export function UsersManager({
  users,
  staff,
  students,
  guardians,
  currentUserId,
  canManageSuperAdmins,
}: {
  users: UserRow[];
  staff: StaffOption[];
  students: StudentOption[];
  guardians: GuardianOption[];
  currentUserId: string;
  canManageSuperAdmins: boolean;
}) {
  const t = useTranslations("settings.users");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | typeof ALL>(ALL);
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [sort, setSort] = useState<SortState<Column>>(null);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  // Kept here, not in the row: a new role can move the row out of the filter.
  const [relink, setRelink] = useState<{ userId: string; role: UserRole } | null>(
    null
  );

  const linkOptions = (role: UserRole): { id: string; label: string }[] => {
    if (role === "parent") {
      return guardians.map((g) => ({
        id: g.id,
        label: `${g.lastName} ${g.firstName}${
          g.children.length > 0 ? ` — ${g.children.join(", ")}` : ""
        }`,
      }));
    }
    if (role === "eleve") {
      return students.map((s) => ({
        id: s.id,
        label: `${s.lastName} ${s.firstName} (${s.matricule})`,
      }));
    }
    return staff.map((s) => ({ id: s.id, label: `${s.lastName} ${s.firstName}` }));
  };

  // The whole list, before it is cut into pages.
  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const found = users.filter((u) => {
      if (roleFilter !== ALL && u.role !== roleFilter) return false;
      if (unlinkedOnly && (u.linkedTo || !needsRecord(u.role))) return false;
      const text = fold(`${u.email ?? ""} ${accountName(u)}`);
      return words.every((w) => text.includes(w));
    });
    if (!sort) return found;
    const { compare } = new Intl.Collator(locale, { sensitivity: "base" });
    const keyOf = {
      user: accountName,
      role: (u: UserRow) => tRoles(u.role),
      link: (u: UserRow) => 
        u.linkedTo
          ? t(`record.${u.linkedTo}`)
          : needsRecord(u.role)
            ? t("unlinked")
            : "",
    }[sort.column];
    const way = sort.descending ? -1 : 1;
    return found.sort(
      (a, b) =>
        way * compare(keyOf(a), keyOf(b)) ||
        compare(accountName(a), accountName(b))
    );
  }, [users, query, roleFilter, unlinkedOnly, sort, locale, t, tRoles]);
  const { rows, toFirstPage, pager } = usePaged(matches, pageSize);

  const unlinkedCount = users.filter(
    (u) => !u.linkedTo && needsRecord(u.role)
  ).length;
  const untouched =
    query === "" && roleFilter === ALL && !unlinkedOnly && sort === null;
  const resetAll = () => {
    setQuery("");
    setRoleFilter(ALL);
    setUnlinkedOnly(false);
    setSort(null);
    toFirstPage();
  };
  const sortBy = (next: SortState<Column>) => {
    setSort(next);
    toFirstPage();
  };

  const roles = manageableRoles(canManageSuperAdmins);
  const partsOf = (u: UserRow) => {
    const canManage = canManageSuperAdmins || u.role !== "super_admin";
    const openLink = (role: UserRole) => setRelink({ userId: u.id, role });
    return {
      identity: <UserIdentity user={u} isSelf={u.id === currentUserId} />,
      link: (
        <UserLink
          user={u}
          onLink={canManage ? () => openLink(u.role) : undefined}
        />
      ),
      actions: canManage && (
        <UserActions
          user={u}
          isSelf={u.id === currentUserId}
          roles={roles}
          onRelink={openLink}
        />
      ),
    };
  };

  return (
    <section aria-label={t("title")} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchField
            label={t("search")}
            value={query}
            onChange={(value) => {
              setQuery(value);
              toFirstPage();
            }}
            className="flex-none md:max-w-none lg:flex-1"
          />
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 md:flex">
            <button
              type="button"
              aria-pressed={unlinkedOnly}
              onClick={() => {
                setUnlinkedOnly(!unlinkedOnly);
                toFirstPage();
              }}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-[0.875rem] border px-3.5 text-sm font-medium whitespace-nowrap shadow-xs transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                unlinkedOnly
                  ? "border-orange-300 bg-orange-100 text-orange-800 dark:border-orange-400/40 dark:bg-orange-400/15 dark:text-orange-200"
                  : "border-input bg-card hover:bg-muted"
              )}
            >
              <Unlink aria-hidden className="size-4" />
              {t("unlinkedFilter")}
              <span className="tabular-nums">({unlinkedCount})</span>
            </button>
            <Button
              type="button"
              variant="ghost"
              disabled={untouched}
              onClick={resetAll}
              className="h-11 text-brand-ink max-sm:w-11"
            >
              <RotateCcw />
              <span className="max-sm:sr-only">{t("reset")}</span>
            </Button>
            {/* On phones there are no column titles to sort with. */}
            <Select
              value={sort ? `${sort.column}:${sort.descending}` : ALL}
              onValueChange={(value) => {
                const [column, descending] = value.split(":");
                sortBy(
                  value === ALL
                    ? null
                    : {
                        column: column as Column,
                        descending: descending === "true",
                      }
                );
              }}
            >
              <SelectTrigger
                aria-label={t("sortBy")}
                className="w-full data-[size=default]:h-11 col-span-full md:hidden"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("sortDefault")}</SelectItem>
                {COLUMNS.flatMap((column) =>
                  [false, true].map((descending) => (
                    <SelectItem
                      key={`${column}:${descending}`}
                      value={`${column}:${descending}`}
                    >
                      {t(descending ? "sortDown" : "sortUp", {
                        column: t(`columns.${column}`),
                      })}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
        {/* One touch per role; on a phone the row slides. */}
        <div
          role="group"
          aria-label={t("role")}
          className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] md:flex-wrap md:pb-0"
        >
          {[{ role: ALL, count: users.length } as const, ...rolesInUse(users)].map(
            ({ role, count }) => {
              const active = roleFilter === role;
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRoleFilter(role);
                    toFirstPage();
                  }}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border ps-3 pe-1.5 text-[0.8rem] font-semibold whitespace-nowrap outline-none transition-[background-color,border-color,color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:h-10",
                    active
                      ? "border-transparent bg-grad-nav text-white shadow-md shadow-primary/30 dark:text-[#140f22]"
                      : "bg-card text-muted-foreground hover:border-primary/50 hover:bg-brand-soft hover:text-brand-ink"
                  )}
                >
                  {role === ALL ? (
                    <UsersRound aria-hidden className="size-3.5" />
                  ) : (
                    <RoleIcon role={role} className="size-3.5" />
                  )}
                  {role === ALL ? t("allRoles") : tRoles(role)}
                  <span
                    className={cn(
                      "grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs tabular-nums",
                      active ? "bg-white/25" : "bg-brand-soft text-brand-ink"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            }
          )}
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={t("emptyTitle")}
          text={t("emptyText")}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t("noMatchTitle")}
          text={t("noMatchText")}
        >
          <Button variant="outline" onClick={resetAll}>
            <RotateCcw />
            {t("reset")}
          </Button>
        </EmptyState>
      ) : (
        <>
          {/* The frame of <Table>, without its scroll: the titles could not
              stick to the page otherwise. */}
          <div className="rounded-2xl border bg-card p-2 shadow-sm max-md:hidden">
            <table className="w-full table-fixed text-sm">
              <TableHeader>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <SortableHead
                      key={column}
                      column={column}
                      sort={sort}
                      onSort={sortBy}
                      className={cn(STICKY, WIDTHS[column])}
                    >
                      {t(`columns.${column}`)}
                    </SortableHead>
                  ))}
                  <TableHead className={cn(STICKY, "w-[15%] max-xl:hidden")}>
                    {t("columns.status")}
                  </TableHead>
                  <TableHead className={cn(STICKY, "w-20 text-end xl:w-24")}>
                    {tCommon("actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u, i) => {
                  const parts = partsOf(u);
                  return (
                    <TableRow
                      key={u.id}
                      style={{ animationDelay: `${Math.min(i, 12) * 28}ms` }}
                      className={cn(
                        "user-row h-[4.5rem]",
                        u.id === currentUserId && "bg-brand-soft/45",
                        u.disabled && "[&>td:not(:last-child)]:opacity-60"
                      )}
                    >
                      <TableCell className="py-2 whitespace-normal">
                        {parts.identity}
                      </TableCell>
                      <TableCell className="py-2 whitespace-normal">
                        <UserRoles user={u} />
                        <div className="mt-1.5 xl:hidden">
                          <UserStatus user={u} />
                        </div>
                      </TableCell>
                      <TableCell className="py-2 whitespace-normal">
                        {parts.link}
                      </TableCell>
                      <TableCell className="py-2 whitespace-normal max-xl:hidden">
                        <UserStatus user={u} />
                      </TableCell>
                      <TableCell className="py-2 text-end">
                        {parts.actions}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((u) => {
              const parts = partsOf(u);
              return (
                <li
                  key={u.id}
                  className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    {parts.identity}
                    {parts.actions}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <UserRoles user={u} />
                      <UserStatus user={u} />
                    </div>
                    {parts.link}
                  </div>
                </li>
              );
            })}
          </ul>

          <Pager
            {...pager}
            onPageSizeChange={(size) => {
              setPageSize(size);
              toFirstPage();
            }}
          />
        </>
      )}

      {relink && (
        <RelinkDialog
          userId={relink.userId}
          role={relink.role}
          options={linkOptions(relink.role)}
          onClose={() => setRelink(null)}
          errorMessage={errorMessage}
        />
      )}
    </section>
  );
}

/** Column titles stay under the top bar (h-20) while the page scrolls. */
const STICKY =
  "sticky top-20 z-10";

const WIDTHS: Record<Column, string> = {
  user: "w-[36%] xl:w-[34%]",
  // Room for the longest role on a tablet.
  role: "w-[34%] xl:w-[23%]",
  link: "",
};
