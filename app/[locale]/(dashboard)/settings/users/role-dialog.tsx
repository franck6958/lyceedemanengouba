"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import type { UserRole } from "@/lib/generated/prisma/client";
import type { ChangeRoleValues } from "@/lib/validation/users";
import { changeUserRole } from "./actions";
import type { UserRow } from "./types";

const recordKind = (role: UserRole) =>
  role === "parent" || role === "eleve" ? role : "staff";

export function RoleDialog({
  user,
  roles,
  onClose,
  onNeedsLink,
  errorMessage,
}: {
  user: UserRow;
  roles: UserRole[];
  onClose: () => void;
  onNeedsLink: (role: UserRole) => void;
  errorMessage: (code: string) => string;
}) {
  const t = useTranslations("settings.users");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const tCommon = useTranslations("common");
  const [role, setRole] = useState<UserRole>(user.role);
  const currentScope = user.section_scope ?? "BOTH";
  const [scope, setScope] =
    useState<ChangeRoleValues["section_scope"]>(currentScope);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const changed =
    role !== user.role || (role === "censeur" && scope !== currentScope);
  const losesRecord = recordKind(role) !== recordKind(user.role);

  const submit = () =>
    startTransition(async () => {
      const result = await attempt(changeUserRole(user.id, {
        role: role as ChangeRoleValues["role"],
        section_scope: scope,
      }));
      if (result === null) return;
      if ("error" in result && result.error) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success(t("roleChanged", { role: tRoles(role) }));
      onClose();
      if ("needsLink" in result && result.needsLink) onNeedsLink(role);
    });

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("changeRoleTitle")}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {user.linkedName ? `${user.linkedName} · ${user.email}` : user.email}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-role">{t("role")}</Label>
          <Select
            value={role}
            onValueChange={(value) => setRole(value as UserRole)}
          >
            <SelectTrigger id="new-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r} value={r}>
                  {tRoles(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {role === "censeur" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-scope">{t("sectionScope")}</Label>
            <Select
              value={scope}
              onValueChange={(value) => setScope(value as typeof scope)}
            >
              <SelectTrigger id="new-scope" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BOTH">{t("bothSections")}</SelectItem>
                <SelectItem value="FR">{tSections("FR")}</SelectItem>
                <SelectItem value="EN">{tSections("EN")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {t(losesRecord ? "changeRoleUnlinks" : "changeRoleHint")}
        </p>
        <DialogFooter>
          <Button onClick={submit} disabled={isPending || !changed}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
