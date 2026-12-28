"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Ban,
  CircleCheck,
  KeyRound,
  Link2,
  LockOpen,
  MoreHorizontal,
  ShieldOff,
  ShieldUser,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { useAttempt } from "@/components/use-attempt";
import type { UserRole } from "@/lib/generated/prisma/client";
import {
  deleteUserAccount,
  resetSecondFactor,
  resetUserPassword,
  setUserDisabled,
  unlockUserAccount,
} from "./actions";
import { RoleDialog } from "./role-dialog";
import type { UserRow } from "./types";
import { accountName } from "./user-parts";
import { needsRecord } from "./user-roles";
import { useErrorMessage } from "./use-error-message";

/** The menu of an account, and the windows it opens. */
export function UserActions({
  user,
  isSelf,
  roles,
  onRelink,
}: {
  user: UserRow;
  isSelf: boolean;
  roles: UserRole[];
  onRelink: (role: UserRole) => void;
}) {
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const errorMessage = useErrorMessage();
  const name = accountName(user);
  const [dialog, setDialog] = useState<"role" | "password" | null>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const run = (
    fn: () => Promise<{ error?: string } | undefined>,
    done = tCommon("save")
  ) =>
    startTransition(async () => {
      const result = await attempt(fn());
      if (result === null) return;
      if (result?.error) {
        toast.error(errorMessage(result.error));
      } else {
        toast.success(done);
      }
    });

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("deleteTitle", { name }),
      description: t("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    run(() => deleteUserAccount(user.id), t("deleted"));
  };

  const handleSecondStep = async () => {
    const ok = await confirm({
      title: t("secondStepTitle", { name }),
      description: t("secondStepText"),
      confirmLabel: t("actionSecondStep"),
      destructive: true,
    });
    if (!ok) return;
    run(() => resetSecondFactor(user.id), t("secondStepRemoved"));
  };

  const handleDisable = async () => {
    const ok = await confirm({
      title: t("disableTitle", { name }),
      description: t("disableText"),
      confirmLabel: t("actionDisable"),
      destructive: true,
    });
    if (!ok) return;
    run(() => setUserDisabled(user.id, true), t("disabledDone"));
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("actionsFor", { name })}
            disabled={isPending}
            className="size-10 rounded-xl border bg-card text-brand-ink shadow-xs hover:border-primary/50 hover:bg-brand-soft hover:text-brand-ink aria-expanded:border-primary/50 aria-expanded:bg-brand-soft md:size-9"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {needsRecord(user.role) && (
            <>
              <DropdownMenuItem onSelect={() => onRelink(user.role)}>
                <Link2 className="size-4" />
                {t("actionRelink")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isSelf}
                onSelect={() => setDialog("role")}
              >
                <ShieldUser className="size-4" />
                {t("actionChangeRole")}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem onSelect={() => setDialog("password")}>
            <KeyRound className="size-4" />
            {t("actionResetPassword")}
          </DropdownMenuItem>
          {/* Only a super administrator; their own, on their account page. */}
          {user.secondStep && !isSelf && roles.includes("super_admin") && (
            <DropdownMenuItem onSelect={handleSecondStep}>
              <ShieldOff className="size-4" />
              {t("actionSecondStep")}
            </DropdownMenuItem>
          )}
          {user.locked && (
            <DropdownMenuItem
              onSelect={() => run(() => unlockUserAccount(user.id))}
            >
              <LockOpen className="size-4" />
              {t("actionUnlock")}
            </DropdownMenuItem>
          )}
          {user.disabled ? (
            <DropdownMenuItem
              onSelect={() =>
                run(() => setUserDisabled(user.id, false), t("enabledDone"))
              }
            >
              <CircleCheck className="size-4" />
              {t("actionEnable")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={isSelf} onSelect={handleDisable}>
              <Ban className="size-4" />
              {t("actionDisable")}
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

      {dialog === "role" && (
        <RoleDialog
          user={user}
          roles={roles}
          onClose={() => setDialog(null)}
          onNeedsLink={onRelink}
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
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await attempt(resetUserPassword(user.id, password));
      if (result === null) return;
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
