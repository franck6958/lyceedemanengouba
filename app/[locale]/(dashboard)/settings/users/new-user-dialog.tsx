"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
import { useAttempt } from "@/components/use-attempt";
import {
  createUserAccountSchema,
  NEW_STAFF,
  type CreateUserAccountValues,
} from "@/lib/validation/users";
import { createUserAccount } from "./actions";
import { isStaffRole, manageableRoles } from "./user-roles";
import type { GuardianOption, StaffOption, StudentOption } from "./types";
import { useErrorMessage } from "./use-error-message";

export function NewUserDialog({
  staff,
  students,
  guardians,
  canManageSuperAdmins,
}: {
  staff: StaffOption[];
  students: StudentOption[];
  guardians: GuardianOption[];
  canManageSuperAdmins: boolean;
}) {
  const t = useTranslations("settings.users");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const tCommon = useTranslations("common");
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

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
      const result = await attempt(createUserAccount(values));
      if (result === null) return;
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-11 max-sm:w-full">
          <Plus className="size-4" />
          {t("new")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("new")}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" type="email" {...register("email")} />
            {errors.email && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">{t("initialPassword")}</Label>
            <Input id="password" type="text" {...register("password")} />
            {errors.password && (
              <p className="text-sm text-destructive">
                {t("passwordMin")}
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
                {[...manageableRoles(canManageSuperAdmins), "inspecteur" as const].map((r) => (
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
          {role === "inspecteur" && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="display_name">{t("inspectorName")}</Label>
                <Input
                  id="display_name"
                  maxLength={100}
                  {...register("display_name")}
                />
                {errors.display_name && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ends_on">{t("inspectorEnd")}</Label>
                <Input id="ends_on" type="date" {...register("ends_on")} />
                <p className="text-xs text-muted-foreground">
                  {t("inspectorHint")}
                </p>
              </div>
            </>
          )}
          {role && isStaffRole(role) && (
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
  );
}
