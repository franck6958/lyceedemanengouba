"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { LoaderCircle, Pencil, Trash2 } from "lucide-react";
import type { AnnouncementItem } from "@/components/announcement-list";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import { deleteAnnouncement, updateAnnouncement } from "./actions";

export function AnnouncementActions({
  announcement,
}: {
  announcement: AnnouncementItem;
}) {
  const t = useTranslations("announcements");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const remove = async () => {
    const ok = await confirm({
      title: t("deleteTitle"),
      description: t("deleteText", { title: announcement.title }),
      confirmLabel: tCommon("delete"),
      destructive: true,
      icon: Trash2,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await attempt(deleteAnnouncement(announcement.id));
      if (result === null) return;
      if (result.error) toast.error(t(`manageErrors.${result.error}`));
      else toast.success(t("deleted"));
    });
  };

  return (
    <div className="-my-1 flex gap-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={() => setEditing(true)}
      >
        <Pencil className="size-4" />
        {tCommon("edit")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={remove}
        className="text-destructive hover:text-destructive"
      >
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Trash2 className="size-4" />
        )}
        {tCommon("delete")}
      </Button>
      {editing && (
        <EditDialog
          announcement={announcement}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function EditDialog({
  announcement,
  onClose,
}: {
  announcement: AnnouncementItem;
  onClose: () => void;
}) {
  const t = useTranslations("announcements");
  const tCommon = useTranslations("common");
  const [title, setTitle] = useState(announcement.title);
  const [body, setBody] = useState(announcement.body);
  const [notify, setNotify] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const ready =
    title.trim() !== "" &&
    body.trim() !== "" &&
    (title.trim() !== announcement.title || body.trim() !== announcement.body);

  const submit = () =>
    startTransition(async () => {
      const result = await attempt(updateAnnouncement(announcement.id, {
        title,
        body,
        notify,
      }));
      if (result === null) return;
      if (result.error) {
        toast.error(t(`manageErrors.${result.error}`));
        return;
      }
      toast.success(t(notify ? "updatedNotified" : "updated"));
      onClose();
    });

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100svh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t("editTitle")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-title">{t("titleField")}</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-body">{t("message")}</Label>
            <Textarea
              id="edit-body"
              rows={5}
              className="max-h-48 min-h-28"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted px-3 py-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={notify}
              onCheckedChange={(checked) => setNotify(checked === true)}
            />
            <span>
              <span className="block font-medium">{t("notifyAgain")}</span>
              <span className="block text-xs text-muted-foreground">
                {t("notifyAgainHint")}
              </span>
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button disabled={isPending || !ready} onClick={submit}>
            {isPending && <LoaderCircle className="animate-spin" />}
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
