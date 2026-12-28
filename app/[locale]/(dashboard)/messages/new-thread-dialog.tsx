"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { LoaderCircle, Search, Send, SquarePen, X } from "lucide-react";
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
import { useAttempt } from "@/components/use-attempt";
import { fold } from "@/lib/fold";
import type { DirectoryEntry } from "@/lib/messaging-types";
import { createThread } from "./actions";
import { ContactAvatar } from "./contact-avatar";

/** Same limit as the server. */
const MAX_RECIPIENTS = 50;
/** A school has thousands of accounts: beyond this, the search narrows down. */
const MAX_SHOWN = 50;

export function NewThreadDialog({ directory }: { directory: DirectoryEntry[] }) {
  const t = useTranslations("messages");
  const tRoles = useTranslations("roles");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = directory.filter((d) => {
    const text = fold(`${d.name} ${tRoles(d.role)}`);
    return words.every((word) => text.includes(word));
  });
  const recipients = directory.filter((d) => selected.includes(d.id));

  const submit = () => {
    startTransition(async () => {
      const res = await attempt(createThread({
        subject,
        body,
        recipient_ids: selected,
      }));
      if (res === null) return;
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      if (res?.success) {
        setOpen(false);
        setQuery("");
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
        <Button
          size="icon"
          aria-label={t("new")}
          title={t("new")}
          className="size-11 shrink-0 rounded-full"
        >
          <SquarePen className="size-5" />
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recipients">{t("recipients")}</Label>
            {recipients.length > 0 && (
              <ul className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                {recipients.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => toggle(d.id)}
                      aria-label={t("removeRecipient", { name: d.name })}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft py-1 pe-2 ps-3 text-sm font-medium text-brand-ink outline-none hover:bg-brand-soft/70 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      {d.name}
                      <X aria-hidden className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="overflow-hidden rounded-xl border">
              <div className="relative border-b">
                <Search
                  aria-hidden
                  className="absolute top-3 start-3 size-4 text-muted-foreground"
                />
                <Input
                  id="recipients"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("searchRecipients")}
                  autoComplete="off"
                  className="rounded-none border-0 ps-9 shadow-none"
                />
              </div>
              <div className="flex h-44 flex-col overflow-y-auto p-1">
                {matches.length === 0 && (
                  <p className="px-2 py-3 text-sm text-muted-foreground">
                    {t(directory.length === 0 ? "noRecipients" : "noMatch")}
                  </p>
                )}
                {matches.slice(0, MAX_SHOWN).map((d) => {
                  const checked = selected.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-accent"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!checked && selected.length >= MAX_RECIPIENTS}
                        onCheckedChange={() => toggle(d.id)}
                      />
                      <ContactAvatar
                        contacts={[d]}
                        className="size-8 text-[0.65rem]"
                      />
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">
                        {tRoles(d.role)}
                      </span>
                    </label>
                  );
                })}
                {matches.length > MAX_SHOWN && (
                  <p className="px-2 py-2 text-xs text-muted-foreground">
                    {t("moreRecipients", { count: matches.length - MAX_SHOWN })}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subject">{t("subject")}</Label>
            <Input
              id="subject"
              maxLength={200}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="body">{t("message")}</Label>
            <Textarea
              id="body"
              className="max-h-48"
              rows={4}
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("filesLater")}</p>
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
            {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
            {t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
