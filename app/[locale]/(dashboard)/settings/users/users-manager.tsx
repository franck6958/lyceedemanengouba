"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Link2,
  LockOpen,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  UserCog,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/generated/prisma/client";
import {
  createUserAccountSchema,
  NEW_STAFF,
  type CreateUserAccountValues,
} from "@/lib/validation/users";
import {
  createUserAccount,
  deleteUserAccount,
  resetUserPassword,
  unlockUserAccount,
} from "./actions";
import { RelinkDialog } from "./relink-dialog";

export type UserRow = {
  id: string;
  email: string | null;
  role: UserRole;
  section_scope: "FR" | "EN" | null;
  linkedName: string | null;
  locked: boolean;
};

export type StaffOption = { id: string; firstName: string; lastName: string };
export type StudentOption = StaffOption & { matricule: string };

export type GuardianOption = {
  id: string;
  firstName: string;
  lastName: string;
  children: string[];
};

/** Roles whose account must be linked to a person to be usable. */
const PORTAL_ROLES: UserRole[] = ["parent", "eleve"];

const PAGE_SIZE = 10;
const ALL = "all";

const ROLE_TONES: Record<UserRole, string> = {
  super_admin: "chip-lavender",
  direction: "chip-lavender",
  censeur: "chip-periwinkle",
  secretariat: "chip-periwinkle",
  enseignant: "chip-aqua",
  eleve: "chip-mint",
  parent: "bg-muted text-muted-foreground",
};

function initials(user: UserRow) {
  const words = (user.linkedName ?? user.email ?? "").split(/\s+/);
  return words
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase();
}

const CREATABLE_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
  "enseignant",
  "eleve",
  "parent",
];

const STAFF_LINKABLE_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
  "enseignant",
];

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
  const tSections = useTranslations("sections");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const [isPending, startTransition] = useTransition();

  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return users.filter((u) => {
      if (roleFilter !== ALL && u.role !== roleFilter) return false;
      const text = fold(`${u.email ?? ""} ${u.linkedName ?? ""}`);
      return words.every((w) => text.includes(w));
    });
  }, [users, query, roleFilter]);
  // Deleting the last row of the last page must not leave an empty page.
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;

  const errorMessage = (code: string) => {
    switch (code) {
      case "email_taken":
        return t("errors.email_taken");
      case "staff_linked":
        return t("errors.staff_linked");
      case "student_linked":
        return t("errors.student_linked");
      case "guardian_linked":
        return t("errors.guardian_linked");
      case "weak_password":
        return t("errors.weak_password");
      case "self_delete":
        return t("errors.self_delete");
      case "last_admin":
        return t("errors.last_admin");
      case "forbidden":
        return t("errors.forbidden");
      case "not_found":
        return t("errors.not_found");
      case "invalid":
        return t("errors.invalid");
      default:
        return t("errors.unknown");
    }
  };

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors },
  } = useForm<CreateUserAccountValues>({
    resolver: zodResolver(createUserAccountSchema),
  });

  const role = useWatch({ control, name: "role" });
  const staffId = useWatch({ control, name: "staff_id" });

  const onSubmit = (values: CreateUserAccountValues) => {
    startTransition(async () => {
      const result = await createUserAccount(values);
      if (result?.error) {
        toast.error(errorMessage(result.error));
      } else {
        toast.success(tCommon("save"));
        reset();
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1 md:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder={t("search")}
            aria-label={t("search")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="h-11 pl-10"
          />
        </div>
        <Select
          value={roleFilter}
          onValueChange={(value) => {
            setRoleFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger
            aria-label={t("role")}
            className="w-full data-[size=default]:h-11 md:w-56"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("allRoles")}</SelectItem>
            {CREATABLE_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {tRoles(r)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="h-11 md:ml-auto">
              <Plus className="size-4" />
              {t("new")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("new")}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Mot de passe initial</Label>
                <Input id="password" type="text" {...register("password")} />
                {errors.password && (
                  <p className="text-sm text-destructive">
                    Minimum 8 caractères.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{t("role")}</Label>
                <Select
                  onValueChange={(value) => {
                    setValue(
                      "role",
                      value as CreateUserAccountValues["role"]
                    );
                    // A teacher needs a staff record: when none is free, go
                    // straight to creating one.
                    setValue(
                      "staff_id",
                      value === "enseignant" && staff.length === 0
                        ? NEW_STAFF
                        : undefined
                    );
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {CREATABLE_ROLES.filter(
                      (r) => canManageSuperAdmins || r !== "super_admin"
                    ).map((r) => (
                      <SelectItem key={r} value={r}>
                        {tRoles(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.role && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              {role === "censeur" && (
                <div className="flex flex-col gap-1.5">
                  <Label>{t("sectionScope")}</Label>
                  <Select
                    onValueChange={(value) =>
                      setValue(
                        "section_scope",
                        value as CreateUserAccountValues["section_scope"]
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("bothSections")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BOTH">{t("bothSections")}</SelectItem>
                      <SelectItem value="FR">{tSections("FR")}</SelectItem>
                      <SelectItem value="EN">{tSections("EN")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {role && STAFF_LINKABLE_ROLES.includes(role) && (
                <div className="flex flex-col gap-1.5">
                  <Label>{t("linkedStaff")}</Label>
                  <Select
                    value={staffId ?? ""}
                    onValueChange={(value) =>
                      setValue("staff_id", value, { shouldValidate: true })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NEW_STAFF}>{t("newStaff")}</SelectItem>
                      {staff.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.lastName} {s.firstName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.staff_id && (
                    <p className="text-sm text-destructive">
                      {errors.staff_id.message}
                    </p>
                  )}
                  {staffId === NEW_STAFF && (
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="staff_last_name">
                          {t("staffLastName")}
                        </Label>
                        <Input
                          id="staff_last_name"
                          {...register("staff_last_name")}
                        />
                        {errors.staff_last_name && (
                          <p className="text-sm text-destructive">
                            {errors.staff_last_name.message}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="staff_first_name">
                          {t("staffFirstName")}
                        </Label>
                        <Input
                          id="staff_first_name"
                          {...register("staff_first_name")}
                        />
                        {errors.staff_first_name && (
                          <p className="text-sm text-destructive">
                            {errors.staff_first_name.message}
                          </p>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground sm:col-span-2">
                        {t("newStaffHint")}
                      </p>
                    </div>
                  )}
                </div>
              )}
              {role === "eleve" && (
                <div className="flex flex-col gap-1.5">
                  <Label>{t("linkedStudent")}</Label>
                  <Select
                    onValueChange={(value) => setValue("student_id", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {students.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.lastName} {s.firstName} ({s.matricule})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.student_id && (
                    <p className="text-sm text-destructive">
                      {errors.student_id.message}
                    </p>
                  )}
                </div>
              )}
              {role === "parent" && (
                <div className="flex flex-col gap-1.5">
                  <Label>{t("linkedGuardian")}</Label>
                  <Select
                    onValueChange={(value) => setValue("guardian_id", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {guardians.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.lastName} {g.firstName}
                          {g.children.length > 0
                            ? ` — ${g.children.join(", ")}`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.guardian_id && (
                    <p className="text-sm text-destructive">
                      {errors.guardian_id.message}
                    </p>
                  )}
                  {guardians.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t("noGuardians")}
                    </p>
                  )}
                </div>
              )}
              <DialogFooter>
                <Button type="submit" disabled={isPending}>
                  {tCommon("save")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="md:w-[42%]">E-mail</TableHead>
            <TableHead className="max-md:hidden">{t("role")}</TableHead>
            <TableHead className="max-md:hidden">{t("linkedTo")}</TableHead>
            <TableHead className="w-14 text-right max-md:px-2 md:w-24">
              <span className="max-md:sr-only">{tCommon("actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matches.length === 0 && (
            <TableEmpty colSpan={4} icon={<UserCog />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {matches.slice(start, start + PAGE_SIZE).map((u) => {
            const badges = (
              <>
                <Badge className={cn(ROLE_TONES[u.role], "text-foreground!")}>
                  {tRoles(u.role)}
                </Badge>
                {u.section_scope && (
                  <Badge variant="secondary">{tSections(u.section_scope)}</Badge>
                )}
                {u.locked && (
                  <Badge variant="destructive">{t("locked")}</Badge>
                )}
              </>
            );
            const unlinked = PORTAL_ROLES.includes(u.role) && !u.linkedName && (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-600 dark:text-amber-400"
              >
                {t("unlinked")}
              </Badge>
            );
            return (
              <TableRow key={u.id}>
                <TableCell className="whitespace-normal max-md:px-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold",
                        ROLE_TONES[u.role]
                      )}
                    >
                      {initials(u)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium wrap-anywhere">
                        {u.email}
                        {u.id === currentUserId && (
                          <span className="ml-1.5 inline-block text-xs font-normal text-muted-foreground">
                            ({t("you")})
                          </span>
                        )}
                      </p>
                      {/* On a phone, the other columns fold under the e-mail. */}
                      <div className="md:hidden">
                        {u.linkedName && (
                          <p className="text-xs text-muted-foreground">
                            {u.linkedName}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {badges}
                          {unlinked}
                        </div>
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal max-md:hidden">
                  <div className="flex flex-wrap gap-1.5">{badges}</div>
                </TableCell>
                <TableCell className="whitespace-normal wrap-anywhere max-md:hidden">
                  {u.linkedName ??
                    (unlinked || (
                      <span className="text-muted-foreground">—</span>
                    ))}
                </TableCell>
                <TableCell className="text-right max-md:px-2">
                  {(canManageSuperAdmins || u.role !== "super_admin") && (
                    <UserRowActions
                      user={u}
                      isSelf={u.id === currentUserId}
                      staff={staff}
                      students={students}
                      guardians={guardians}
                      errorMessage={errorMessage}
                    />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {matches.length > 0
            ? t("range", {
                from: start + 1,
                to: Math.min(start + PAGE_SIZE, matches.length),
                total: matches.length,
              })
            : tCommon("results", { count: 0 })}
        </p>
        {totalPages > 1 && (
          <Pagination
            page={safePage}
            totalPages={totalPages}
            onChange={setPage}
          />
        )}
      </div>
    </div>
  );
}

/** First, last and nearby pages; null marks a gap. Always 7 slots at most. */
function pageSlots(page: number, total: number): (number | null)[] {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (total <= 7) return range(1, total);
  if (page <= 4) return [...range(1, 5), null, total];
  if (page >= total - 3) return [1, null, ...range(total - 4, total)];
  return [1, null, page - 1, page, page + 1, null, total];
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");

  return (
    <nav
      aria-label={t("pages")}
      className="flex items-center gap-2 max-sm:w-full max-sm:justify-between"
    >
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft className="size-4" />
        {tCommon("previous")}
      </Button>
      <span className="text-sm text-muted-foreground tabular-nums lg:hidden">
        {page} / {totalPages}
      </span>
      <ul className="flex items-center gap-1 max-lg:hidden">
        {pageSlots(page, totalPages).map((slot, i) => (
          <li key={i} className="grid min-w-9 place-items-center">
            {slot === null ? (
              <span aria-hidden className="text-muted-foreground">
                …
              </span>
            ) : (
              <Button
                variant="ghost"
                aria-label={tCommon("pageOf", {
                  page: slot,
                  total: totalPages,
                })}
                aria-current={slot === page ? "page" : undefined}
                onClick={() => onChange(slot)}
                className={cn(
                  "h-9 min-w-9 px-2 font-medium tabular-nums",
                  slot === page &&
                    "bg-brand-soft font-bold text-brand-ink hover:bg-brand-soft hover:text-brand-ink"
                )}
              >
                {slot}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        {tCommon("next")}
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}

function UserRowActions({
  user,
  isSelf,
  staff,
  students,
  guardians,
  errorMessage,
}: {
  user: UserRow;
  isSelf: boolean;
  staff: StaffOption[];
  students: StudentOption[];
  guardians: GuardianOption[];
  errorMessage: (code: string) => string;
}) {
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<"relink" | "password" | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (
    fn: () => Promise<{ error?: string } | undefined>,
    onDone?: () => void
  ) =>
    startTransition(async () => {
      const result = await fn();
      if (result?.error) {
        toast.error(errorMessage(result.error));
      } else {
        toast.success(tCommon("save"));
        onDone?.();
      }
    });

  const linkOptions = (): { id: string; label: string }[] => {
    if (user.role === "parent") {
      return guardians.map((g) => ({
        id: g.id,
        label: `${g.lastName} ${g.firstName}${
          g.children.length > 0 ? ` — ${g.children.join(", ")}` : ""
        }`,
      }));
    }
    if (user.role === "eleve") {
      return students.map((s) => ({
        id: s.id,
        label: `${s.lastName} ${s.firstName} (${s.matricule})`,
      }));
    }
    return staff.map((s) => ({ id: s.id, label: `${s.lastName} ${s.firstName}` }));
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: tCommon("deleteTitle"),
      description: tCommon("deleteDescription"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    run(() => deleteUserAccount(user.id));
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={tCommon("actions")}
            disabled={isPending}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("relink")}>
            <Link2 className="size-4" />
            {t("actionRelink")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("password")}>
            <KeyRound className="size-4" />
            {t("actionResetPassword")}
          </DropdownMenuItem>
          {user.locked && (
            <DropdownMenuItem
              onSelect={() => run(() => unlockUserAccount(user.id))}
            >
              <LockOpen className="size-4" />
              {t("actionUnlock")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={isSelf}
            onSelect={handleDelete}
          >
            <Trash2 className="size-4" />
            {tCommon("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "relink" && (
        <RelinkDialog
          userId={user.id}
          role={user.role}
          options={linkOptions()}
          onClose={() => setDialog(null)}
          errorMessage={errorMessage}
        />
      )}
      {dialog === "password" && (
        <ResetPasswordDialog
          user={user}
          onClose={() => setDialog(null)}
          errorMessage={errorMessage}
        />
      )}
    </>
  );
}

function ResetPasswordDialog({
  user,
  onClose,
  errorMessage,
}: {
  user: UserRow;
  onClose: () => void;
  errorMessage: (code: string) => string;
}) {
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");
  const [password, setPassword] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await resetUserPassword(user.id, password);
      if (result?.error) {
        toast.error(errorMessage(result.error));
      } else {
        toast.success(t("passwordReset"));
        onClose();
      }
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("resetPasswordTitle")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reset-password">{t("newPassword")}</Label>
          <Input
            id="reset-password"
            type="text"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={isPending || password.length < 8}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
