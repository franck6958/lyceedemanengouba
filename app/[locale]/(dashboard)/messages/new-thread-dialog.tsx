"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import type { DirectoryEntry } from "@/lib/messaging";
import { createThread } from "./actions";

export function NewThreadDialog({ directory }: { directory: DirectoryEntry[] }) {
  const t = useTranslations("messages");
  const tRoles = useTranslations("roles");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const submit = () => {
    startTransition(async () => {
      const res = await createThread({
        subject,
        body,
        recipient_ids: selected,
      });
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      if (res?.success) {
        toast.success(t("sent"));
        setOpen(false);
        setSubject("");
        setBody("");
        setSelected([]);
        router.push(`/messages/${res.threadId}`);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          {t("new")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("new")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>{t("recipients")}</Label>
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-md border p-2">
              {directory.length === 0 ? (
                <p className="px-1 py-2 text-sm text-muted-foreground">
                  {t("noRecipients")}
                </p>
              ) : (
                directory.map((d) => (
                  <label
                    key={d.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-accent"
                  >
                    <Checkbox
                      checked={selected.includes(d.id)}
                      onCheckedChange={() => toggle(d.id)}
                    />
                    <span className="flex-1">{d.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {tRoles(d.role)}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subject">{t("subject")}</Label>
            <Input
              id="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="body">{t("message")}</Label>
            <Textarea
              id="body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={
              isPending ||
              !subject.trim() ||
              !body.trim() ||
              selected.length === 0
            }
            onClick={submit}
          >
            {t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
