"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, UserCog } from "lucide-react";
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
import type {
  UserRole,
  Staff,
  Student,
} from "@/lib/generated/prisma/client";
import {
  createUserAccountSchema,
  type CreateUserAccountValues,
} from "@/lib/validation/users";
import { createUserAccount } from "./actions";

export type UserRow = {
  id: string;
  email: string | null;
  role: UserRole;
  section_scope: "FR" | "EN" | null;
  linkedName: string | null;
};

export type GuardianOption = {
  id: string;
  firstName: string;
  lastName: string;
  children: string[];
};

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
}: {
  users: UserRow[];
  staff: Staff[];
  students: Student[];
  guardians: GuardianOption[];
}) {
  const t = useTranslations("settings.users");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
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
                  onValueChange={(value) =>
                    setValue(
                      "role",
                      value as CreateUserAccountValues["role"]
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {CREATABLE_ROLES.map((r) => (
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
                    onValueChange={(value) => setValue("staff_id", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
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
      <p className="text-xs text-muted-foreground">
        {tCommon("results", { count: users.length })}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>E-mail</TableHead>
            <TableHead>{t("role")}</TableHead>
            <TableHead>Lié à</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.length === 0 && (
            <TableEmpty colSpan={3} icon={<UserCog />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {users.map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">{u.email}</TableCell>
              <TableCell>
                <Badge variant="outline">{tRoles(u.role)}</Badge>
                {u.section_scope && (
                  <Badge variant="secondary" className="ml-2">
                    {tSections(u.section_scope)}
                  </Badge>
                )}
              </TableCell>
              <TableCell>{u.linkedName ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
