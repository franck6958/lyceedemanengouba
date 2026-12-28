"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Bell,
  BellOff,
  Languages,
  LoaderCircle,
  Megaphone,
  Plus,
  School,
  Send,
  UsersRound,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import type { SectionCode, UserRole } from "@/lib/generated/prisma/enums";
import { createAnnouncement } from "./actions";

/**
 * One audience per announcement: a reader sees it as soon as one of its
 * targets matches, so combining them would widen the audience, not narrow it.
 */
const AUDIENCES = [
  { value: "everyone", icon: Megaphone },
  { value: "section", icon: Languages },
  { value: "class", icon: School },
  { value: "role", icon: UsersRound },
] as const;
type Audience = (typeof AUDIENCES)[number]["value"];

type AnnouncementRole = Exclude<UserRole, "inspecteur" | "secretariat">;
const ROLES: AnnouncementRole[] = [
  "parent",
  "eleve",
  "enseignant",
  "censeur",
  "intendant",
  "direction",
  "super_admin",
];

export function NewAnnouncementDialog({
  sections,
  classes,
}: {
  sections: { id: string; code: SectionCode }[];
  classes: { id: string; name: string }[];
}) {
  const t = useTranslations("announcements");
  const tRoles = useTranslations("roles");
  const tSections = useTranslations("sections");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Audience>("everyone");
  /** The section, class or role chosen; empty until one is. */
  const [target, setTarget] = useState("");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const options = {
    everyone: [],
    section: sections.map((s) => ({ value: s.id, label: tSections(s.code) })),
    class: classes.map((c) => ({ value: c.id, label: c.name })),
    role: ROLES.map((r) => ({ value: r as string, label: tRoles(r) })),
  }[audience];

  const ready =
    title.trim() !== "" &&
    body.trim() !== "" &&
    (audience === "everyone" || target !== "");
  // Same rule as the server: only messages to the staff leave parents out.
  const notifiesParents =
    audience !== "role" || target === "parent" || target === "eleve";

  const submit = () => {
    startTransition(async () => {
      const result = await attempt(createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        section_id: audience === "section" ? target : undefined,
        class_id: audience === "class" ? target : undefined,
        role: audience === "role" ? (target as AnnouncementRole) : undefined,
      }));
      if (result === null) return;
      if (result.error) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("published"));
      setOpen(false);
      setTitle("");
      setBody("");
      setAudience("everyone");
      setTarget("");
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
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100svh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t("new")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">
              {t("audience")}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {AUDIENCES.map(({ value, icon: Icon }) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
                >
                  <input
                    type="radio"
                    name="audience"
                    value={value}
                    checked={audience === value}
                    onChange={() => {
                      setAudience(value);
                      setTarget("");
                    }}
                    className="sr-only"
                  />
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {t(`audiences.${value}`)}
                </label>
              ))}
            </div>
            {audience !== "everyone" && (
              <Select key={audience} value={target} onValueChange={setTarget}>
                <SelectTrigger
                  aria-label={t(`audiences.${audience}`)}
                  className="w-full"
                >
                  <SelectValue placeholder={t(`choose.${audience}`)} />
                </SelectTrigger>
                <SelectContent position="popper">
                  {options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">{t("titleField")}</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="body">{t("message")}</Label>
            <Textarea
              id="body"
              rows={5}
              className="max-h-48 min-h-28"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          {(audience === "everyone" || target !== "") && (
            <p className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">
              {notifiesParents ? (
                <Bell aria-hidden className="size-4 shrink-0" />
              ) : (
                <BellOff aria-hidden className="size-4 shrink-0" />
              )}
              {t(notifiesParents ? "parentsNotified" : "parentsNotNotified")}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button disabled={isPending || !ready} onClick={submit}>
            {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
            {t("publish")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
