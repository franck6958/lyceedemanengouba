"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { GraduationCap, PenLine, Search, Send, Wallet } from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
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
import type { NoticeStudent } from "@/lib/finance/notices";
import { fold } from "@/lib/fold";
import { NOTICE_GAP, NOTICES_AT_ONCE } from "@/lib/validation/finance";
import { sendNotice } from "../actions";

const ALL = "all";
/** Ready-made texts, with the gaps to fill in brackets. */
const MODELS = [
  { id: "contest", icon: GraduationCap },
  { id: "payment", icon: Wallet },
  { id: "free", icon: PenLine },
] as const;
type Model = (typeof MODELS)[number]["id"];

export function NoticeForm({
  students,
  classes,
}: {
  students: NoticeStudent[];
  classes: { id: string; name: string }[];
}) {
  const t = useTranslations("intendance.notices");
  const tUnpaid = useTranslations("intendance.unpaid");
  const tFees = useTranslations("fees");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const textOf = (model: Model) =>
    model === "free"
      ? { subject: "", message: "" }
      : { subject: t(`${model}.subject`), message: t(`${model}.message`) };

  const [model, setModel] = useState<Model>("contest");
  const [{ subject, message }, setText] = useState(() => textOf("contest"));
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState(ALL);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  /** Kept when a sending is cut short, so that the next try goes on with it. */
  const batch = useRef<string | null>(null);

  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return students.filter((s) => {
      if (classId !== ALL && s.class.id !== classId) return false;
      const text = fold(`${s.name} ${s.matricule}`);
      return words.every((w) => text.includes(w));
    });
  }, [students, query, classId]);
  const { rows: pageItems, toFirstPage, pager } = usePaged(matches);
  const available = matches.filter((s) => s.reachable);
  const shownChosen = available.filter((s) => chosen.has(s.id)).length;

  const write = (text: Partial<{ subject: string; message: string }>) => {
    batch.current = null;
    setText((before) => ({ ...before, ...text }));
  };
  const choose = (ids: string[], on: boolean) => {
    batch.current = null;
    setChosen((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    toFirstPage();
  };

  const gap = NOTICE_GAP.exec(`${subject}\n${message}`)?.[0];
  const ready =
    !gap &&
    subject.trim().length >= 3 &&
    message.trim().length >= 10 &&
    chosen.size > 0;

  const send = async () => {
    const ids = [...chosen];
    const ok = await confirm({
      title: tUnpaid("confirm", { count: ids.length }),
      description: t("confirmHint", { subject: subject.trim() }),
      confirmLabel: tUnpaid("send"),
      icon: Send,
    });
    if (!ok) return;
    const id = (batch.current ??= crypto.randomUUID());
    startTransition(async () => {
      const total = { sent: 0, unreached: 0, skipped: 0 };
      let failed = false;
      for (let n = 0; n < ids.length && !failed; n += NOTICES_AT_ONCE) {
        setProgress(n);
        try {
          const result = await sendNotice({
            batch: id,
            subject,
            message,
            student_ids: ids.slice(n, n + NOTICES_AT_ONCE),
          });
          if ("error" in result) failed = true;
          else {
            total.sent += result.sent;
            total.unreached += result.unreached;
            total.skipped += result.skipped;
          }
        } catch {
          failed = true;
        }
      }
      setProgress(null);
      const text = t("result", total);
      if (failed) {
        toast.error(`${t("interrupted")} ${text}`);
        return;
      }
      batch.current = null;
      setChosen(new Set());
      setText(textOf(model));
      if (total.sent > 0) toast.success(text);
      else toast.warning(text);
    });
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="font-bold">{t("write")}</h2>
        <div role="group" aria-label={t("model")} className="grid grid-cols-3 gap-2">
          {MODELS.map(({ id, icon: Icon }) => (
            <Button
              key={id}
              type="button"
              variant={model === id ? "secondary" : "outline"}
              aria-pressed={model === id}
              disabled={isPending}
              onClick={() => {
                setModel(id);
                write(textOf(id));
              }}
              className="h-11 px-2"
            >
              <Icon className="size-4 max-sm:hidden" />
              {t(`models.${id}`)}
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notice-subject">{t("subject")}</Label>
          <Input
            id="notice-subject"
            maxLength={120}
            value={subject}
            disabled={isPending}
            onChange={(e) => write({ subject: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notice-message">{t("message")}</Label>
          <Textarea
            id="notice-message"
            rows={9}
            maxLength={2000}
            className="max-h-96"
            value={message}
            disabled={isPending}
            onChange={(e) => write({ message: e.target.value })}
          />
          <p
            role="status"
            className={
              gap
                ? "text-xs font-medium text-destructive"
                : "text-xs text-muted-foreground"
            }
          >
            {gap ? t("gap", { gap }) : t("messageHint")}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="font-bold">{t("recipients")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select value={classId} onValueChange={change(setClassId)}>
            <SelectTrigger
              aria-label={tFees("class")}
              className="w-full data-[size=default]:h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{tFees("allClasses")}</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder={tFees("searchStudent")}
              aria-label={tFees("searchStudent")}
              value={query}
              onChange={(e) => change(setQuery)(e.target.value)}
              className="h-11 ps-10"
            />
          </div>
        </div>
        {available.length > 0 && (
          <label className="flex min-h-10 items-center gap-3 border-b px-1 pb-2 text-sm font-medium">
            <Checkbox
              checked={
                shownChosen === available.length
                  ? true
                  : shownChosen > 0
                    ? "indeterminate"
                    : false
              }
              disabled={isPending}
              onCheckedChange={(on) =>
                choose(available.map((s) => s.id), on === true)
              }
            />
            {tUnpaid("selectAll", { count: available.length })}
          </label>
        )}
        {pageItems.length === 0 ? (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">
            {tCommon("noResults")}
          </p>
        ) : (
          <ul className="-mt-2 flex flex-col divide-y">
            {pageItems.map((s) => (
              <li key={s.id}>
                <label className="flex min-h-12 items-center gap-3 px-1 py-2">
                  <Checkbox
                    checked={chosen.has(s.id)}
                    disabled={isPending || !s.reachable}
                    onCheckedChange={(on) => choose([s.id], on === true)}
                  />
                  <span className="min-w-0 flex-1 text-sm font-medium wrap-break-word">
                    {s.name}
                    {!s.reachable && (
                      <span className="block text-xs text-destructive">
                        {t("noContact")}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {s.class.name}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {matches.length > 0 && <Pager {...pager} />}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            {t("chosen", { count: chosen.size })}
            {chosen.size > 0 && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={() => choose([...chosen], false)}
              >
                {t("clear")}
              </Button>
            )}
          </p>
          <Button disabled={isPending || !ready} onClick={send}>
            <Send className="size-4" />
            {progress === null
              ? tUnpaid("send")
              : tUnpaid("progress", { done: progress, total: chosen.size })}
          </Button>
        </div>
      </section>
    </div>
  );
}
