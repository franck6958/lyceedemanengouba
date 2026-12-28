import { useTranslations } from "next-intl";
import { Ban, IdCard, Lock, ShieldCheck, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { UserRow } from "./types";
import { needsRecord, RoleAvatar, RoleBadge } from "./user-roles";

const personName = (user: UserRow) => user.linkedName ?? user.displayName;

/** What to call an account: the person, or else the e-mail. */
export const accountName = (user: UserRow) =>
  personName(user) ?? user.email ?? "—";

/** Avatar, name and e-mail of an account. */
export function UserIdentity({
  user,
  isSelf,
}: {
  user: UserRow;
  isSelf: boolean;
}) {
  const t = useTranslations("settings.users");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <RoleAvatar name={accountName(user)} role={user.role} />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.95rem] font-semibold tracking-tight">
          <span className="min-w-0 wrap-anywhere">{accountName(user)}</span>
          {isSelf && <Badge className="py-0">{t("you")}</Badge>}
        </p>
        {personName(user) && (
          <p className="text-[0.8rem] text-muted-foreground wrap-anywhere">
            {user.email}
          </p>
        )}
      </div>
    </div>
  );
}

/** Role and section of an account. */
export function UserRoles({ user }: { user: UserRow }) {
  const tSections = useTranslations("sections");
  return (
    <div className="flex flex-wrap gap-1.5">
      <RoleBadge role={user.role} />
      {user.section_scope && (
        <Badge variant="secondary" className="py-1">
          {tSections(user.section_scope)}
        </Badge>
      )}
    </div>
  );
}

/** Whether the account can sign in, and how well it is protected. */
export function UserStatus({ user }: { user: UserRow }) {
  const t = useTranslations("settings.users");
  return (
    <div className="flex flex-wrap gap-1.5">
      {user.active && !user.locked && (
        <Badge className="gap-1.5 bg-emerald-100 py-1 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">
          <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
          {t("active")}
        </Badge>
      )}
      {user.secondStep && (
        <Badge variant="secondary" className="py-1">
          <ShieldCheck aria-hidden />
          {t("secondStep")}
        </Badge>
      )}
      {user.disabled && (
        <Badge className="bg-slate-200 py-1 text-slate-800 dark:bg-slate-400/20 dark:text-slate-200">
          <Ban aria-hidden />
          {t("disabled")}
        </Badge>
      )}
      {user.locked && (
        <Badge className="bg-red-100 py-1 text-red-800 dark:bg-red-400/15 dark:text-red-200">
          <Lock aria-hidden />
          {t("locked")}
        </Badge>
      )}
    </div>
  );
}

/** The record behind an account, or the way to link one. */
export function UserLink({
  user,
  onLink,
}: {
  user: UserRow;
  /** Absent when the reader may not manage this account. */
  onLink?: () => void;
}) {
  const t = useTranslations("settings.users");
  if (user.linkedTo) {
    return (
      <span className="inline-flex items-center gap-2.5 text-sm font-medium">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-[0.65rem] bg-brand-soft text-brand-ink"
        >
          <IdCard className="size-4" />
        </span>
        {t(`record.${user.linkedTo}`)}
      </span>
    );
  }
  if (!needsRecord(user.role)) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }
  const look =
    "gap-1.5 border border-dashed border-orange-400/70 bg-orange-100 py-1 text-orange-800 dark:bg-orange-400/15 dark:text-orange-200";
  const content = (
    <>
      <Unlink aria-hidden />
      {t("unlinked")}
    </>
  );
  if (!onLink) return <Badge className={look}>{content}</Badge>;
  return (
    <Badge
      asChild
      className={cn(
        look,
        "cursor-pointer outline-none hover:bg-orange-200 dark:hover:bg-orange-400/25"
      )}
    >
      <button
        type="button"
        onClick={onLink}
        title={t("actionRelink")}
        aria-label={t("linkAccount", { name: accountName(user) })}
      >
        {content}
      </button>
    </Badge>
  );
}
