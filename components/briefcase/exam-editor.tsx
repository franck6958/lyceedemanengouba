"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  Camera,
  CircleCheck,
  Clock,
  FileUp,
  LoaderCircle,
  MailCheck,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteExam,
  deleteExamPage,
  sortExamPages,
} from "@/app/[locale]/(dashboard)/briefcase/exams/actions";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Link, useRouter } from "@/i18n/navigation";
import type { DraftPage } from "@/lib/briefcase/device";
import { takeOverExam } from "@/lib/briefcase/handoff";
import { framePage } from "@/lib/briefcase/pictures";
import { MAX_EXAM_PAGES } from "@/lib/briefcase/rules";
import { EXAM_PARTS, type ExamDetail, type ExamPart } from "@/lib/briefcase/types";
import { cn } from "@/lib/utils";
import { PARTS } from "./exam-files";
import { examHref, useExamDay } from "./exams-home";
import { IMAGE_ACCEPT, PDF_ACCEPT, sortFiles } from "./files";
import { PageCamera } from "./page-camera";
import { PageEditor } from "./page-editor";
import { Picker, Thumb } from "./page-parts";
import { codeOf, send } from "./send";
import { ScreenFrame } from "./ui";
import { useExamError } from "./use-exam-error";
import { usePageMaker } from "./use-page-maker";

/** A page on the server (`src`) or made here (`draft`), sent as it is made. */
type Item = {
  id: string;
  part: ExamPart;
  src?: string;
  draft?: DraftPage;
  state: "sending" | "failed" | "sent";
};

/** One exam: its three parts, page by page, and who has read it. */
export function ExamEditor({ exam }: { exam: ExamDetail }) {
  const t = useTranslations("exams");
  const tBriefcase = useTranslations("briefcase");
  const tCommon = useTranslations("common");
  const day = useExamDay();
  const errorText = useExamError();
  const router = useRouter();
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();

  const [items, setItems] = useState<Item[]>(() =>
    EXAM_PARTS.flatMap((part) =>
      exam.pages[part].map(({ id, src }) => ({ id, src, part, state: "sent" as const }))
    )
  );
  /** As it is now, for the work that goes on in the background. */
  const latest = useRef(items);
  const change = (next: Item[]) => {
    latest.current = next;
    setItems(next);
  };
  const patch = (id: string, by: Partial<Item>) =>
    change(latest.current.map((i) => (i.id === id ? { ...i, ...by } : i)));
  const uploads = useRef<Promise<void>>(Promise.resolve());
  const [camera, setCamera] = useState<ExamPart | null>(null);
  const [editing, setEditing] = useState<{ item: Item; page: DraftPage } | null>(null);

  const saveOrder = async (part: ExamPart) => {
    const ids = latest.current
      .filter((i) => i.part === part && i.state === "sent")
      .map((i) => i.id);
    const result = await sortExamPages(exam.id, part, ids).catch(() => ({
      error: "failed" as const,
    }));
    if ("error" in result) toast.error(errorText(result.error));
  };
  /** One after the other: they arrive in the order they were taken. */
  const upload = (id: string, reorder = false) => {
    patch(id, { state: "sending" });
    uploads.current = uploads.current.then(async () => {
      const item = latest.current.find((i) => i.id === id);
      if (!item?.draft) return;
      const { blob, width, height } = item.draft;
      try {
        await send(
          `/api/briefcase/exams/${exam.id}/pages?${new URLSearchParams({
            page: id,
            part: item.part,
            width: String(width),
            height: String(height),
          })}`,
          blob
        );
        if (latest.current.some((i) => i.id === id)) {
          patch(id, { state: "sent" });
          // It went after those that did not wait for it.
          if (reorder) await saveOrder(item.part);
        } else await deleteExamPage(exam.id, id).catch(console.error);
      } catch (error) {
        console.error(error);
        patch(id, { state: "failed" });
        toast.error(errorText(codeOf(error)));
      }
    });
  };
  const { making, addPhotos, addPdf } = usePageMaker<ExamPart>({
    room: () => latest.current.length < MAX_EXAM_PAGES,
    add: (page, part) => {
      const id = crypto.randomUUID();
      change([...latest.current, { id, part, draft: { ...page, id }, state: "sending" }]);
      upload(id);
    },
    onError: (error) => toast.error(errorText(codeOf(error))),
  });
  const addFiles = (part: ExamPart, files: File[]) => {
    const { batches, refused } = sortFiles(files);
    for (const name of refused) toast.error(tBriefcase("refused", { name }));
    for (const b of batches) {
      if (b.kind === "pdf") addPdf(b.files[0], part);
      else if (b.kind === "images") addPhotos(b.files, false, part);
      else toast.error(t("noOffice", { name: b.files[0].name }));
    }
  };

  // Those chosen while filing it.
  const begin = useEffectEvent(() => {
    for (const { part, kind, blob, name } of takeOverExam(exam.id)) {
      if (kind === "pdf") addPdf(new File([blob], name), part);
      else addPhotos([blob], kind === "photo", part);
    }
  });
  useEffect(() => {
    // Once the page is there: React may set effects up twice while developing.
    const timer = setTimeout(begin);
    return () => clearTimeout(timer);
  }, []);

  const unsent = items.filter((i) => i.state !== "sent").length + making.total - making.done;
  useEffect(() => {
    if (unsent === 0) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [unsent]);
  const leave = async (href: string) => {
    if (unsent > 0) {
      const agreed = await confirm({
        title: t("leaveTitle"),
        description: t("leaveText", { count: unsent }),
        confirmLabel: t("leaveConfirm"),
        destructive: true,
      });
      if (!agreed) return;
    }
    router.push(href);
  };

  const open = async (item: Item) => {
    if (item.draft) return setEditing({ item, page: item.draft });
    try {
      const response = await fetch(item.src!);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const size = await createImageBitmap(blob);
      const { width, height } = size;
      size.close();
      setEditing({
        item,
        page: { id: item.id, source: blob, blob, width, height, quad: null, turn: 0, clean: false },
      });
    } catch (error) {
      console.error(error);
      toast.error(tBriefcase("pageFailed"));
    }
  };
  const editedItem = editing && items.find((i) => i.id === editing.item.id);
  const siblings = items.filter((i) => i.part === editedItem?.part);
  const place = siblings.findIndex((i) => i.id === editedItem?.id);
  const move = (by: -1 | 1) => {
    if (!editedItem) return;
    const other = siblings[place + by];
    if (!other) return;
    const next = [...latest.current];
    const a = next.findIndex((i) => i.id === editedItem.id);
    const b = next.findIndex((i) => i.id === other.id);
    [next[a], next[b]] = [next[b], next[a]];
    change(next);
    startTransition(() => saveOrder(editedItem.part));
  };
  const removePage = async () => {
    if (!editedItem) return;
    setEditing(null);
    const before = latest.current;
    change(before.filter((i) => i.id !== editedItem.id));
    // One being sent is taken back when it arrives.
    const result = await deleteExamPage(exam.id, editedItem.id).catch(() => ({
      error: "failed" as const,
    }));
    if ("error" in result) {
      change(before);
      toast.error(errorText(result.error));
    }
  };
  const remove = async () => {
    const agreed = await confirm({
      title: tBriefcase("deleteTitle", { title: exam.title }),
      description: exam.state === "sent" ? t("deleteSent") : tBriefcase("deleteText"),
      confirmLabel: tCommon("delete"),
      destructive: true,
      icon: Trash2,
    });
    if (!agreed) return;
    startTransition(async () => {
      const result = await deleteExam(exam.id).catch(() => ({ error: "failed" as const }));
      if ("error" in result) toast.error(errorText(result.error));
      else {
        toast.success(t("deleted"));
        router.push("/briefcase/exams");
      }
    });
  };

  const sent = exam.state === "sent";
  return (
    <ScreenFrame
      title={exam.title}
      back="/briefcase/exams"
      onBack={() => void leave("/briefcase/exams")}
      footer={
        exam.state === "coming" ? (
          <p className="flex items-center justify-center gap-2 py-2 text-center text-muted-foreground">
            <Clock aria-hidden className="size-4 shrink-0" />
            {t("sendFrom", { day: day(exam.heldOn) })}
          </p>
        ) : (
          <Button
            type="button"
            size="lg"
            variant={sent ? "outline" : "default"}
            className="w-full"
            disabled={unsent > 0}
            onClick={() => router.push(`${examHref(exam.id)}/send`)}
          >
            {unsent > 0 ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : sent ? (
              <Pencil aria-hidden />
            ) : (
              <Send aria-hidden />
            )}
            {sent ? t("changeSending") : t("send")}
          </Button>
        )
      }
    >
      <section className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="min-w-0 flex-1">
          <p className="font-bold wrap-anywhere">
            {exam.title}, {exam.subject}
          </p>
          <p className="text-muted-foreground">
            {[
              exam.className,
              exam.state === "coming"
                ? t("plannedOn", { day: day(exam.heldOn) })
                : t("heldOn", { day: day(exam.heldOn) }),
              ...(exam.graded ? [t("grades", { count: exam.grades })] : []),
            ].join(" · ")}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={t("edit")}
          title={t("edit")}
          onClick={() => void leave(`${examHref(exam.id)}/edit`)}
        >
          <Pencil aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-destructive"
          disabled={isPending}
          aria-label={t("delete")}
          title={t("delete")}
          onClick={() => void remove()}
        >
          <Trash2 aria-hidden />
        </Button>
      </section>

      {sent && <Readers exam={exam} />}
      {sent && <p className="rounded-2xl bg-brand-soft px-4 py-3">{t("liveChanges")}</p>}

      {making.total > 0 && (
        <p role="status" className="inline-flex items-center gap-2 font-semibold">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {tBriefcase("making", {
            done: Math.min(making.done + 1, making.total),
            total: making.total,
          })}
        </p>
      )}
      {EXAM_PARTS.map((part) => (
        <Part
          key={part}
          part={part}
          items={items.filter((i) => i.part === part)}
          full={items.length >= MAX_EXAM_PAGES}
          onCamera={() => setCamera(part)}
          onFiles={(files) => addFiles(part, files)}
          onPhotos={(files) => addPhotos(files, true, part)}
          onOpen={(item) => void open(item)}
          onRetry={(item) => upload(item.id, true)}
        />
      ))}

      {camera && (
        <PageCamera
          count={items.filter((i) => i.part === camera).length + making.total - making.done}
          full={items.length + making.total - making.done >= MAX_EXAM_PAGES}
          onShot={(photo) => addPhotos([photo], true, camera)}
          onPhone={() => {
            document.getElementById(`exam-photo-${camera}`)?.click();
            setCamera(null);
          }}
          onClose={() => setCamera(null)}
        />
      )}
      {editing && editedItem && (
        <PageEditor
          key={editing.page.id}
          page={editing.page}
          position={place + 1}
          total={siblings.length}
          onApply={async (framing) => {
            try {
              const made = {
                ...editing.page,
                ...framing,
                ...(await framePage(editing.page.source, framing)),
              };
              patch(made.id, { draft: made });
              setEditing(null);
              upload(made.id);
            } catch (error) {
              toast.error(errorText(codeOf(error)));
            }
          }}
          onMove={move}
          onDelete={() => void removePage()}
          onClose={() => setEditing(null)}
        />
      )}
    </ScreenFrame>
  );
}

function Part({
  part,
  items,
  full,
  onCamera,
  onFiles,
  onPhotos,
  onOpen,
  onRetry,
}: {
  part: ExamPart;
  items: Item[];
  full: boolean;
  onCamera: () => void;
  onFiles: (files: File[]) => void;
  onPhotos: (files: File[]) => void;
  onOpen: (item: Item) => void;
  onRetry: (item: Item) => void;
}) {
  const t = useTranslations("exams");
  const tBriefcase = useTranslations("briefcase");
  const files = useRef<HTMLInputElement>(null);
  const { icon: Icon, chip } = PARTS[part];
  return (
    <section aria-labelledby={`exam-${part}`} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id={`exam-${part}`} className="text-base font-bold">
            {t(`parts.${part}`)}
          </h2>
          <p className="text-muted-foreground">
            {items.length > 0
              ? tBriefcase("pages", { count: items.length })
              : t(`partHints.${part}`)}
          </p>
        </div>
      </div>
      {items.length > 0 && (
        <ol className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {items.map((item, i) => (
            <li key={item.id} className="relative flex flex-col gap-1.5">
              <Thumb
                blob={item.draft?.blob}
                src={item.src}
                label={t("editPage", { part: t(`parts.${part}`), page: i + 1 })}
                onClick={() => onOpen(item)}
                className={cn(item.state === "sending" && "opacity-60")}
              />
              {item.state === "sending" && (
                <LoaderCircle aria-label={t("sendingPage")} className="pointer-events-none absolute top-1/3 left-1/2 size-7 -translate-x-1/2 animate-spin text-brand-ink" />
              )}
              {item.state === "failed" && (
                <button
                  type="button"
                  onClick={() => onRetry(item)}
                  className="absolute inset-x-1 top-1/3 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-destructive px-1 text-xs font-bold text-white outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <RefreshCw aria-hidden className="size-3.5" />
                  {tBriefcase("retry")}
                </button>
              )}
              <span aria-hidden className="text-center text-xs font-bold tabular-nums">
                {i + 1}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!full && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={onCamera}>
            <Camera aria-hidden />
            {t("photo")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            onClick={() => files.current?.click()}
          >
            <FileUp aria-hidden />
            {t("file")}
          </Button>
        </div>
      )}
      <Picker ref={files} accept={`${IMAGE_ACCEPT},${PDF_ACCEPT}`} multiple onFiles={onFiles} />
      <Picker id={`exam-photo-${part}`} accept={IMAGE_ACCEPT} capture="environment" onFiles={onPhotos} />
    </section>
  );
}

/** Which families have opened it. */
function Readers({ exam }: { exam: ExamDetail }) {
  const t = useTranslations("exams");
  const format = useFormatter();
  const locale = useLocale();
  // Those who have not read come first: they are the ones to call.
  const rank = (r: ExamDetail["readers"][number]) => (r.readAt ? 2 : r.account ? 0 : 1);
  const readers = [...exam.readers].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, locale)
  );
  return (
    <details className="rounded-2xl border bg-card shadow-sm">
      <summary className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl chip-mint">
          <MailCheck className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">
            {t("readBy", { read: exam.read, total: exam.families })}
          </span>
          <span className="block text-brand-ink">{t("seeReaders")}</span>
        </span>
      </summary>
      <ul className="divide-y border-t">
        {readers.map((r) => {
          const Icon = r.readAt ? CircleCheck : r.account ? Clock : UserX;
          return (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <Icon
                aria-hidden
                className={cn("size-5 shrink-0", r.readAt ? "text-success" : "text-muted-foreground")}
              />
              <Link
                href={`/students/${r.id}`}
                className="min-w-0 flex-1 rounded font-semibold wrap-anywhere outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {r.name}
              </Link>
              <span className="shrink-0 text-muted-foreground">
                {r.readAt
                  ? t("readOn", {
                      day: format.dateTime(new Date(r.readAt), {
                        day: "numeric",
                        month: "short",
                        timeZone: "Africa/Douala",
                      }),
                    })
                  : r.account
                    ? t("notRead")
                    : t("noAccount")}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
