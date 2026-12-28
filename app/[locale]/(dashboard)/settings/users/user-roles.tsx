import { useTranslations } from "next-intl";
import {
  BookOpen,
  ClipboardCheck,
  Eye,
  FolderOpen,
  GraduationCap,
  HandCoins,
  Landmark,
  type LucideIcon,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/lib/generated/prisma/client";
import { RETIRED_ROLES } from "@/lib/roles";
import { cn } from "@/lib/utils";

/** Every pair reaches a 4.5:1 contrast. Orange is kept for "not linked". */
const ROLE_LOOKS: Record<
  UserRole,
  { icon: LucideIcon; tone: string; avatar: string }
> = {
  super_admin: {
    icon: ShieldCheck,
    tone: "bg-brand-soft text-brand-ink",
    avatar: "from-violet-500 to-fuchsia-500",
  },
  direction: {
    icon: Landmark,
    tone: "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-400/15 dark:text-fuchsia-200",
    avatar: "from-fuchsia-500 to-pink-500",
  },
  censeur: {
    icon: ClipboardCheck,
    tone: "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200",
    avatar: "from-indigo-500 to-blue-500",
  },
  secretariat: {
    icon: FolderOpen,
    tone: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
    avatar: "from-sky-500 to-cyan-600",
  },
  enseignant: {
    icon: BookOpen,
    tone: "bg-cyan-100 text-cyan-900 dark:bg-cyan-400/15 dark:text-cyan-200",
    avatar: "from-cyan-500 to-teal-600",
  },
  intendant: {
    icon: HandCoins,
    tone: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
    avatar: "from-amber-500 to-orange-600",
  },
  inspecteur: {
    icon: Eye,
    tone: "bg-violet-100 text-violet-900 dark:bg-violet-400/15 dark:text-violet-200",
    avatar: "from-purple-500 to-indigo-600",
  },
  eleve: {
    icon: GraduationCap,
    tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200",
    avatar: "from-emerald-500 to-green-600",
  },
  parent: {
    icon: UsersRound,
    tone: "bg-slate-200/70 text-slate-700 dark:bg-slate-400/15 dark:text-slate-200",
    avatar: "from-slate-400 to-slate-600",
  },
};

export const ROLES = (Object.keys(ROLE_LOOKS) as UserRole[]).filter(
  (role) => !RETIRED_ROLES.includes(role)
);

/** Every role that has an account, even one that is no longer given. */
export const rolesInUse = (users: { role: UserRole }[]) =>
  (Object.keys(ROLE_LOOKS) as UserRole[])
    .map((role) => ({ role, count: users.filter((u) => u.role === role).length }))
    .filter(({ count }) => count > 0);

/** Only a super administrator gives these two roles (lib/accounts.ts). An account is an
 *  inspector's from the start: nobody becomes one. */
export const manageableRoles = (canManageSuperAdmins: boolean) =>
  ROLES.filter(
    (role): role is Exclude<UserRole, "inspecteur" | "secretariat"> =>
      role !== "inspecteur" &&
      (canManageSuperAdmins || (role !== "super_admin" && role !== "direction"))
  );

/** Roles linked to a staff record, not to a pupil or a guardian. */
export const isStaffRole = (role: UserRole) =>
  role !== "parent" && role !== "eleve" && role !== "inspecteur";

/** Accounts that never need a record. */
export const needsRecord = (role: UserRole) => role !== "inspecteur";

export function RoleIcon({ role, className }: { role: UserRole; className?: string }) {
  const { icon: Icon } = ROLE_LOOKS[role];
  return <Icon aria-hidden className={className} />;
}

export function RoleBadge({ role }: { role: UserRole }) {
  const t = useTranslations("roles");
  const { icon: Icon, tone } = ROLE_LOOKS[role];
  return (
    <Badge className={cn("max-w-full gap-1.5 py-1 text-start whitespace-normal", tone)}>
      <Icon aria-hidden />
      {t(role)}
    </Badge>
  );
}

/** Initials in the colours of the role. Decorative: the name is beside it. */
export function RoleAvatar({ name, role }: { name: string; role: UserRole }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-[0.8rem] font-bold tracking-wide text-white shadow-sm ring-1 ring-inset ring-white/25",
        ROLE_LOOKS[role].avatar
      )}
    >
      {name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase()}
    </span>
  );
}
