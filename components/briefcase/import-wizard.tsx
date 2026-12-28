"use client";

import { type ComponentProps, useEffect, useEffectEvent, useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  BriefcaseBusiness,
  Camera,
  Check,
  ChevronRight,
  Files,
  FileText,
  Images,
  LoaderCircle,
  type LucideIcon,
  Plus,
  Presentation,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  closeCourse,
  openCourse,
  saveCourse,
} from "@/app/[locale]/(dashboard)/briefcase/actions";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useRouter } from "@/i18n/navigation";
import {
  clearDraft,
  type DraftPage,
  dropDraftPage,
  keepCourse,
  readDraft,
  writeDraft,
  writeDraftPage,
} from "@/lib/briefcase/device";
import { takeOver } from "@/lib/briefcase/handoff";
import { PdfError, pdfToPages } from "@/lib/briefcase/pdf";
import {
  detectPage,
  type Framing,
  framePage,
  PictureError,
  toSource,
} from "@/lib/briefcase/pictures";
import {
  type CourseError,
  MAX_FILE_BYTES,
  MAX_PAGES,
  MAX_TEACHER_BYTES,
} from "@/lib/briefcase/rules";
import type { CourseKind, FilingOptions } from "@/lib/briefcase/types";
import { cn } from "@/lib/utils";
import type { CourseValues } from "@/lib/validation/briefcase";
import { emptyValues, FilingForm } from "./filing-form";
import {
  type Batch,
  IMAGE_ACCEPT,
  OFFICE_ACCEPT,
  PDF_ACCEPT,
  sortFiles,
  titleOf,
} from "./files";
import { PageCamera } from "./page-camera";
import { PageEditor } from "./page-editor";
import { KindIcon, ScreenFrame, useExtent } from "./ui";
import { useObjectUrl } from "./use-object-url";

type Step = "choose" | "pages" | "file";

class SendError extends Error {
  constructor(readonly code: CourseError | "invalid" | "gone") {
    super(code);
  }
}

/** One request, tried again when the network fails: it often comes back. */
async function send(url: string, body: Blob) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body,
    }).catch(() => null);
    if (response?.ok) return;
    if (response && response.status < 500) {
      const result = await response.json().catch(() => null);
      throw new SendError(result?.error ?? "failed");
    }
    if (attempt === 3) throw new SendError(response ? "failed" : "offline");
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

const codeOf = (error: unknown) =>
  error instanceof PdfError
    ? error.code
    : error instanceof PictureError
      ? (error.message as CourseError)
      : error instanceof SendError
        ? error.code
        : "failed";

export function ImportWizard({
  user,
  options,
}: {
  user: string;
  options: FilingOptions;
}) {
  const t = useTranslations("briefcase");
  const locale = useLocale();
  const router = useRouter();
  const confirm = useConfirm();
  const format = useFormatter();
  const extent = useExtent();

  const [step, setStep] = useState<Step>("choose");
  const [kind, setKind] = useState<CourseKind>("photo");
  const [pages, setPages] = useState<DraftPage[]>([]);
  const [office, setOffice] = useState<File | null>(null);
  const [queue, setQueue] = useState<Batch[]>([]);
  const [values, setValues] = useState<CourseValues>(() => emptyValues(options, ""));
  const [keep, setKeep] = useState(true);
  const [titleMissing, setTitleMissing] = useState(false);
  const [found, setFound] = useState<Awaited<ReturnType<typeof readDraft>>>(null);
  const [camera, setCamera] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  /** Pages being made from a file or from photos. */
  const [making, setMaking] = useState({ done: 0, total: 0 });
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);

  const pickPhoto = useRef<HTMLInputElement>(null);
  const pickPdf = useRef<HTMLInputElement>(null);
  const pickImages = useRef<HTMLInputElement>(null);
  const pickOffice = useRef<HTMLInputElement>(null);
  const pickMore = useRef<HTMLInputElement>(null);

  /** The pages as they are now, for the work that goes on in the background. */
  const latest = useRef<DraftPage[]>([]);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const stop = useRef<AbortController>(new AbortController());
  /** What the server already has of this course. */
  const sent = useRef<{ id: string; signature: string; count: number } | null>(null);

  const change = (next: DraftPage[], as: CourseKind = kind) => {
    latest.current = next;
    setPages(next);
    void writeDraft(user, {
      kind: as,
      title: values.title,
      order: next.map((p) => p.id),
    });
  };
  const add = async (page: Omit<DraftPage, "id">, as: CourseKind) => {
    const made = { ...page, id: crypto.randomUUID() };
    await writeDraftPage(user, made);
    change([...latest.current, made], as);
  };

  /** One thing at a time: a phone has little memory, and the order matters. */
  const enqueue = (total: number, work: (signal: AbortSignal) => Promise<void>) => {
    const { signal } = stop.current;
    setMaking((m) => ({ ...m, total: m.total + total }));
    chain.current = chain.current.then(async () => {
      if (signal.aborted) return;
      try {
        await work(signal);
      } catch (error) {
        if (signal.aborted) return;
        console.error(error);
        toast.error(t(`errors.${codeOf(error)}`));
      }
    });
    const own = chain.current;
    void own.then(() => {
      if (chain.current === own) setMaking({ done: 0, total: 0 });
    });
  };
  const advance = () => setMaking((m) => ({ ...m, done: m.done + 1 }));

  const room = () => latest.current.length < MAX_PAGES;
  const addPhotos = (photos: Blob[], as: "photo" | "images") => {
    for (const photo of photos) {
      enqueue(1, async () => {
        if (!room()) throw new PdfError("too_many_pages");
        const source = await toSource(photo);
        // A photo of a notebook is straightened; a picture is left as it is.
        const framing: Framing =
          as === "photo"
            ? { quad: await detectPage(source), turn: 0, clean: true }
            : { quad: null, turn: 0, clean: false };
        await add({ source, ...framing, ...(await framePage(source, framing)) }, kindOf(as));
        advance();
      });
    }
  };
  const addPdf = (file: File, as: CourseKind) =>
    enqueue(1, (signal) =>
      pdfToPages(
        file,
        async (picture, position, total) => {
          if (signal.aborted) return;
          if (!room()) throw new PdfError("too_many_pages");
          if (position === 1) {
            setMaking((m) => ({ ...m, total: m.total - 1 + total }));
          }
          await add(
            { source: picture.blob, quad: null, turn: 0, clean: false, ...picture },
            as
          );
          advance();
        },
        signal
      )
    );
  /** The first pages say what the course is. */
  const kindOf = (as: CourseKind): CourseKind =>
    latest.current.length > 0 ? kindRef.current : as;
  const kindRef = useRef<CourseKind>("photo");
  const settle = (as: CourseKind) => {
    kindRef.current = as;
    setKind(as);
  };

  /** Starts a new course from one batch of files. */
  const start = (batch: Batch) => {
    const [file] = batch.files;
    settle(batch.kind);
    sent.current = null;
    setTitleMissing(false);
    setValues((v) => ({
      ...v,
      title: batch.kind === "images" && batch.files.length > 1 ? "" : titleOf(file.name),
      syllabusLessonId: null,
      note: "",
    }));
    change([], batch.kind);
    if (batch.kind === "office") {
      setOffice(file);
      setStep("file");
      return;
    }
    setOffice(null);
    setStep("pages");
    if (batch.kind === "pdf") addPdf(file, "pdf");
    else addPhotos(batch.files, "images");
  };
  const open = (files: File[]) => {
    const { batches, refused } = sortFiles(files);
    const heavy = batches.filter(
      (b) => b.kind === "office" && b.files[0].size > MAX_FILE_BYTES
    );
    for (const name of refused) toast.error(t("refused", { name }));
    for (const b of heavy) toast.error(t("officeTooBig", { name: b.files[0].name }));
    const [first, ...rest] = batches.filter((b) => !heavy.includes(b));
    if (!first) return;
    setFound(null);
    setQueue(rest);
    start(first);
  };
  const openCamera = () => {
    if (step === "choose") {
      setFound(null);
      settle("photo");
      sent.current = null;
      change([], "photo");
      setStep("pages");
    }
    setCamera(true);
  };

  const begin = useEffectEvent(() => {
    const files = takeOver();
    if (files.length > 0) open(files);
    else void readDraft(user).then(setFound);
  });
  useEffect(() => {
    // Once the page is there: React may set effects up twice while developing.
    const timer = setTimeout(begin);
    return () => clearTimeout(timer);
  }, []);
  useEffect(
    () => () => {
      stop.current.abort();
      stop.current = new AbortController();
    },
    []
  );

  const reset = () => {
    stop.current.abort();
    stop.current = new AbortController();
    latest.current = [];
    setPages([]);
    setOffice(null);
    sent.current = null;
    void clearDraft(user);
    setValues((v) => ({ ...v, title: "", syllabusLessonId: null, note: "" }));
    setStep("choose");
  };
  const back = async () => {
    if (step === "file" && !office) {
      setStep("pages");
      return;
    }
    if (pages.length > 0 || making.total > 0 || office) {
      const agreed = await confirm({
        title: t("giveUpTitle"),
        description: t("giveUp"),
        confirmLabel: t("giveUpConfirm"),
        destructive: true,
      });
      if (!agreed) return;
    }
    setQueue([]);
    reset();
  };

  const move = (id: string, to: number) => {
    const from = pages.findIndex((p) => p.id === id);
    if (from < 0 || to < 0 || to >= pages.length || to === from) return;
    const next = [...pages];
    next.splice(to, 0, ...next.splice(from, 1));
    change(next);
  };

  const submit = async () => {
    if (!values.title.trim()) {
      setTitleMissing(true);
      return;
    }
    setTitleMissing(false);
    const total = office ? 1 : pages.length;
    setSending({ done: sent.current?.count ?? 0, total });
    try {
      // Tried again after a failure: only what is missing leaves, unless the
      // pages have changed since.
      const signature = office
        ? `${office.name}${office.size}${office.lastModified}`
        : pages.map((p) => `${p.id}:${p.blob.size}:${p.turn}`).join();
      if (sent.current?.signature === signature) {
        const result = await saveCourse(sent.current.id, values);
        if ("error" in result) throw new SendError(result.error);
      } else {
        const result = await openCourse(kind, values);
        if ("error" in result) throw new SendError(result.error);
        sent.current = { id: result.id, signature, count: 0 };
      }
      const course = sent.current!;
      const address = `/api/briefcase/courses/${course.id}`;
      setSending({ done: course.count, total });
      if (office && course.count === 0) {
        await send(`${address}/file?${new URLSearchParams({ name: office.name })}`, office);
        course.count = 1;
      }
      for (let i = course.count; !office && i < pages.length; i++) {
        const { blob, width, height } = pages[i];
        await send(
          `${address}/pages?${new URLSearchParams({
            position: String(i + 1),
            width: String(width),
            height: String(height),
          })}`,
          blob
        );
        course.count = i + 1;
        setSending({ done: i + 1, total });
      }
      const result = await closeCourse(course.id, pages.length);
      if ("error" in result) throw new SendError(result.error);
      if (keep) {
        await keepCourse(user, course.id, locale).catch(() =>
          toast.error(t("errors.keep"))
        );
      }
      toast.success(t("added", { title: values.title.trim() }));
      await clearDraft(user);
      const [next, ...rest] = queue;
      setSending(null);
      if (next) {
        setQueue(rest);
        start(next);
      } else {
        router.push("/briefcase");
      }
    } catch (error) {
      console.error(error);
      // A server action that can't be reached throws.
      const code =
        error instanceof SendError ? error.code : navigator.onLine ? "failed" : "offline";
      if (code === "gone") sent.current = null;
      toast.error(t(`errors.${code}`));
      setSending(null);
    }
  };

  const inputs = (
    <>
      <Picker ref={pickPhoto} accept={IMAGE_ACCEPT} capture="environment" onFiles={(files) => addPhotos(files, "photo")} />
      <Picker ref={pickPdf} accept={PDF_ACCEPT} multiple onFiles={open} />
      <Picker ref={pickImages} accept={IMAGE_ACCEPT} multiple onFiles={open} />
      <Picker ref={pickOffice} accept={OFFICE_ACCEPT} multiple onFiles={open} />
      <Picker
        ref={pickMore}
        accept={`${IMAGE_ACCEPT},${PDF_ACCEPT}`}
        multiple
        onFiles={(files) => {
          const { batches, refused } = sortFiles(files);
          for (const name of refused) toast.error(t("refused", { name }));
          for (const b of batches) {
            if (b.kind === "pdf") addPdf(b.files[0], kindOf("pdf"));
            else if (b.kind === "images") addPhotos(b.files, "images");
            else toast.error(t("refused", { name: b.files[0].name }));
          }
        }}
      />
      {camera && (
        <PageCamera
          count={pages.length + making.total - making.done}
          full={pages.length + making.total - making.done >= MAX_PAGES}
          onShot={(photo) => addPhotos([photo], "photo")}
          onPhone={() => {
            setCamera(false);
            pickPhoto.current?.click();
          }}
          onClose={() => setCamera(false)}
        />
      )}
    </>
  );

  if (step === "choose") {
    const share = options.usedBytes / MAX_TEACHER_BYTES;
    return (
      <ScreenFrame title={t("add")} back="/briefcase">
        {found && (
          <section className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-brand-soft p-4">
            <p>
              <strong>{t("unfinishedTitle")}</strong>{" "}
              {t("unfinished", { count: found.pages.length })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => {
                  settle(found.draft.kind);
                  latest.current = found.pages;
                  setPages(found.pages);
                  setValues((v) => ({ ...v, title: found.draft.title }));
                  setFound(null);
                  setStep("pages");
                }}
              >
                {t("goOn")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFound(null);
                  void clearDraft(user);
                }}
              >
                {t("forget")}
              </Button>
            </div>
          </section>
        )}
        <p className="text-muted-foreground">{t("addText")}</p>
        <button
          type="button"
          onClick={openCamera}
          className="flex flex-col items-start gap-4 rounded-2xl border border-primary/60 bg-brand-soft p-5 text-start outline-none transition-colors hover:border-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span aria-hidden className="grid size-13 place-items-center rounded-xl bg-card text-brand-ink shadow-sm">
            <Camera className="size-6" />
          </span>
          <span>
            <span className="block text-base font-bold">{t("ways.photo")}</span>
            <span className="mt-1 block text-muted-foreground">{t("ways.photoText")}</span>
          </span>
        </button>
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          <Way icon={FileText} chip="chip-lavender" title={t("ways.pdf")} text={t("ways.pdfText")} onClick={() => pickPdf.current?.click()} />
          <Way icon={Images} chip="chip-aqua" title={t("ways.images")} text={t("ways.imagesText")} onClick={() => pickImages.current?.click()} />
          <Way icon={Presentation} chip="chip-periwinkle" title={t("ways.office")} text={t("ways.officeText")} onClick={() => pickOffice.current?.click()} />
        </ul>
        <div className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl chip-mint">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <p className="font-bold">{t("yours")}</p>
            <p className="text-muted-foreground">{t("yoursText")}</p>
          </div>
        </div>
        <p className="mt-auto text-center text-xs text-muted-foreground">
          {t("ownOnly")}
          {share >= 0.5 && (
            <>
              <br />
              {t("used", {
                share: format.number(Math.min(1, share), { style: "percent" }),
              })}
            </>
          )}
        </p>
        {inputs}
      </ScreenFrame>
    );
  }

  const busy = making.total > 0;
  if (step === "pages") {
    const index = pages.findIndex((p) => p.id === editing);
    const edited = pages[index];
    return (
      <ScreenFrame
        title={t("checkPages")}
        back="/briefcase"
        onBack={() => void back()}
        footer={
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={busy || pages.length === 0}
            onClick={() => setStep("file")}
          >
            <ArrowRight aria-hidden className="rtl:rotate-180" />
            {t("continue")}
          </Button>
        }
      >
        <div role="status" className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full chip-lavender px-3 py-1.5 text-foreground!">
            <Files aria-hidden className="size-3.5" />
            {t("pages", { count: pages.length })}
          </span>
          {busy ? (
            <span className="inline-flex items-center gap-1.5 rounded-full chip-aqua px-3 py-1.5 text-foreground!">
              <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
              {t("making", { done: Math.min(making.done + 1, making.total), total: making.total })}
            </span>
          ) : (
            pages.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full chip-mint px-3 py-1.5 text-foreground!">
                <Check aria-hidden className="size-3.5" />
                {kind === "photo" ? t("straightened") : t("lightened")}
              </span>
            )
          )}
        </div>
        <p className="text-muted-foreground">{t("pagesHint")}</p>
        <ol className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5">
          {pages.map((page, i) => (
            <li
              key={page.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                setDragged(page.id);
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(e) => dragged && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged) move(dragged, i);
                setDragged(null);
              }}
              className={cn("flex flex-col gap-1.5", dragged === page.id && "opacity-40")}
            >
              <Thumb
                blob={page.blob}
                label={t("editPage", { page: i + 1 })}
                onClick={() => setEditing(page.id)}
              />
              <span className="text-center text-xs font-bold tabular-nums">{i + 1}</span>
            </li>
          ))}
          {pages.length < MAX_PAGES && (
            <li>
              <button
                type="button"
                onClick={() => (kind === "photo" ? openCamera() : pickMore.current?.click())}
                className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary bg-brand-soft font-bold text-brand-ink outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {kind === "photo" ? <Camera aria-hidden className="size-6" /> : <Plus aria-hidden className="size-6" />}
                {t("addPage")}
              </button>
            </li>
          )}
        </ol>
        {edited && (
          <PageEditor
            key={edited.id}
            page={edited}
            position={index + 1}
            total={pages.length}
            onApply={async (framing) => {
              try {
                const made = {
                  ...edited,
                  ...framing,
                  ...(await framePage(edited.source, framing)),
                };
                await writeDraftPage(user, made);
                change(latest.current.map((p) => (p.id === made.id ? made : p)));
                setEditing(null);
              } catch (error) {
                toast.error(t(`errors.${codeOf(error)}`));
              }
            }}
            onMove={(by) => move(edited.id, index + by)}
            onDelete={() => {
              setEditing(null);
              void dropDraftPage(user, edited.id);
              change(pages.filter((p) => p.id !== edited.id));
            }}
            onClose={() => setEditing(null)}
          />
        )}
        {inputs}
      </ScreenFrame>
    );
  }

  const size = office ? office.size : pages.reduce((sum, p) => sum + p.blob.size, 0);
  return (
    <ScreenFrame
      title={t("file")}
      back="/briefcase"
      onBack={() => !sending && void back()}
      footer={
        <div className="flex flex-col gap-2">
          {sending && (
            <div
              role="progressbar"
              aria-label={t("sending")}
              aria-valuemin={0}
              aria-valuemax={sending.total}
              aria-valuenow={sending.done}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-brand-ink transition-[width]"
                style={{ width: `${(sending.done / sending.total) * 100}%` }}
              />
            </div>
          )}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={!!sending}
            onClick={() => void submit()}
          >
            {sending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <BriefcaseBusiness aria-hidden />
            )}
            {sending
              ? office
                ? t("sending")
                : t("sendingPages", { done: sending.done, total: sending.total })
              : t("putAway")}
          </Button>
        </div>
      }
    >
      {queue.length > 0 && (
        <p className="rounded-2xl bg-brand-soft px-4 py-3">
          {t("queue", { count: queue.length })}
        </p>
      )}
      <div className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm">
        <KindIcon kind={kind} />
        <div className="min-w-0">
          <p className="truncate font-bold">
            {office?.name ?? (values.title.trim() || t("untitled"))}
          </p>
          <p className="text-muted-foreground">
            {[
              extent({ kind, pages: pages.length }),
              t("size", { size: Math.max(0.1, size / (1024 * 1024)) }),
            ].join(" · ")}
          </p>
        </div>
      </div>
      {office && <p className="text-muted-foreground">{t("officeAdvice")}</p>}
      <fieldset disabled={!!sending} className="contents">
        <FilingForm
          options={options}
          values={values}
          onChange={setValues}
          keep={keep}
          onKeep={setKeep}
          titleMissing={titleMissing && !values.title.trim()}
        />
      </fieldset>
    </ScreenFrame>
  );
}

function Picker({
  onFiles,
  ...props
}: Omit<ComponentProps<"input">, "onChange"> & { onFiles: (files: File[]) => void }) {
  return (
    <input
      {...props}
      type="file"
      hidden
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        // The same file can be chosen again.
        e.target.value = "";
        if (files.length > 0) onFiles(files);
      }}
    />
  );
}

function Way({
  icon: Icon,
  chip,
  title,
  text,
  onClick,
}: {
  icon: LucideIcon;
  chip: string;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-4 p-4 text-start outline-none hover:bg-brand-soft/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}>
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          <span className="block text-muted-foreground">{text}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
      </button>
    </li>
  );
}

function Thumb({
  blob,
  label,
  onClick,
}: {
  blob: Blob;
  label: string;
  onClick: () => void;
}) {
  const url = useObjectUrl(blob);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="aspect-[3/4] w-full overflow-hidden rounded-xl border bg-white shadow-sm outline-none hover:border-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- still in the browser
        <img src={url} alt="" draggable={false} className="size-full object-contain" />
      )}
    </button>
  );
}
