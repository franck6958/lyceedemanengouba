"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { CircleAlert, LoaderCircle, Paperclip, SendHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENTS } from "@/lib/attachments";
import { cn } from "@/lib/utils";
import { FileLabel } from "./attachments";
import { FileError, type LocalFile, prepareFile } from "@/lib/prepare-file";

/** Where a message is written. Files can also be pasted or dropped on it. */
export function Composer({
  onSend,
}: {
  onSend: (body: string, files: LocalFile[]) => void;
}) {
  const t = useTranslations("messages");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [preparing, setPreparing] = useState(false);
  /** Files refused: said here, where a toast would hide the send button. */
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const canSend = !preparing && (body.trim() !== "" || files.length > 0);

  const add = async (chosen: File[]) => {
    if (chosen.length === 0) return;
    const room = MAX_ATTACHMENTS - files.length;
    const refused =
      chosen.length > room
        ? [t("tooManyFiles", { count: MAX_ATTACHMENTS })]
        : [];
    setPreparing(true);
    for (const file of chosen.slice(0, room)) {
      try {
        const ready = await prepareFile(file);
        setFiles((all) => [...all, ready]);
      } catch (error) {
        const code = error instanceof FileError ? error.code : "file_failed";
        refused.push(`${file.name} : ${t(`errors.${code}`)}`);
      }
    }
    setProblems(refused);
    setPreparing(false);
    field.current?.focus();
  };

  const remove = (file: LocalFile) => {
    if (file.url) URL.revokeObjectURL(file.url);
    setFiles((all) => all.filter((f) => f.key !== file.key));
  };

  const submit = () => {
    if (!canSend) return;
    onSend(body.trim(), files);
    setBody("");
    setFiles([]);
    setProblems([]);
    field.current?.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(false);
        void add([...e.dataTransfer.files]);
      }}
      className="shrink-0 border-t bg-card p-2 sm:p-3"
    >
      {problems.length > 0 && (
        <div
          role="alert"
          className="mb-2 flex items-start gap-2.5 rounded-xl bg-destructive/10 py-1.5 pe-1.5 ps-3 text-sm text-destructive animate-in fade-in slide-in-from-bottom-2"
        >
          <CircleAlert aria-hidden className="mt-1.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1 py-1 break-words">
            {problems.map((problem, i) => (
              <p key={i}>{problem}</p>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setProblems([])}
            aria-label={t("closeAlert")}
            className="grid size-7 shrink-0 place-items-center rounded-full outline-none hover:bg-destructive/10 focus-visible:ring-[3px] focus-visible:ring-destructive/40"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {files.length > 0 && (
        <ul className="mb-2 flex gap-2 overflow-x-auto pt-2 pe-2">
          {files.map((file) => (
            <li
              key={file.key}
              className="relative shrink-0 animate-in fade-in zoom-in-95"
            >
              {file.url ? (
                <Image
                  src={file.url}
                  alt={file.name}
                  width={64}
                  height={64}
                  unoptimized
                  className="size-16 rounded-xl border object-cover"
                />
              ) : (
                <div className="flex h-16 w-52 items-center gap-2.5 rounded-xl border px-2.5">
                  <FileLabel name={file.name} size={file.size} />
                </div>
              )}
              <button
                type="button"
                onClick={() => remove(file)}
                aria-label={t("removeFile", { name: file.name })}
                className="absolute -top-2 -end-2 grid size-6 place-items-center rounded-full bg-foreground text-background shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        className={cn(
          "flex items-end gap-1 rounded-3xl border bg-muted p-1 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25",
          dragging && "border-dashed border-ring bg-brand-soft"
        )}
      >
        <input
          ref={picker}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            void add([...(e.target.files ?? [])]);
            // The same file can be chosen again.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={preparing || files.length >= MAX_ATTACHMENTS}
          onClick={() => picker.current?.click()}
          aria-label={t("attach")}
          title={t("attach")}
          className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-brand-ink"
        >
          {preparing ? <LoaderCircle className="animate-spin" /> : <Paperclip />}
        </Button>
        <Textarea
          ref={field}
          rows={1}
          maxLength={5000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => {
            const pasted = [...e.clipboardData.files];
            if (pasted.length === 0) return;
            e.preventDefault();
            void add(pasted);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
          aria-label={t("replyPlaceholder")}
          placeholder={t("replyPlaceholder")}
          className="max-h-36 min-h-10 resize-none border-0 bg-transparent px-1.5 py-2 leading-6 shadow-none focus-visible:ring-0 md:text-[0.95rem] dark:bg-transparent"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          aria-label={t("send")}
          title={`${t("send")} (Ctrl + Enter)`}
          className="size-10 shrink-0 rounded-full transition-transform active:scale-90"
        >
          <SendHorizontal />
        </Button>
      </div>
    </form>
  );
}
