"use client";

import { useState } from "react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import {
  Download,
  File as FileIcon,
  FileSpreadsheet,
  FileText,
  type LucideIcon,
  Presentation,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { extensionOf, isImageType } from "@/lib/attachments";
import { cn } from "@/lib/utils";

export type ShownFile = {
  key: string;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Where to load it from; null while a file is on its way. */
  url: string | null;
};

function lookOf(name: string): { icon: LucideIcon; tone: string } {
  switch (extensionOf(name)) {
    case "pdf":
      return { icon: FileText, tone: "bg-destructive/10 text-destructive" };
    case "doc":
    case "docx":
    case "txt":
      return { icon: FileText, tone: "chip-periwinkle" };
    case "xls":
    case "xlsx":
    case "csv":
      return { icon: FileSpreadsheet, tone: "chip-mint" };
    case "ppt":
    case "pptx":
      return { icon: Presentation, tone: "bg-warning/10 text-warning" };
    default:
      return { icon: FileIcon, tone: "chip-lavender" };
  }
}

export function useFileSize() {
  const format = useFormatter();
  return (bytes: number) =>
    bytes < 1_000_000
      ? format.number(Math.max(1, Math.round(bytes / 1000)), {
          style: "unit",
          unit: "kilobyte",
        })
      : format.number(bytes / 1_000_000, {
          style: "unit",
          unit: "megabyte",
          maximumFractionDigits: 1,
        });
}

/** Icon, name and size of a file. */
export function FileLabel({ name, size }: { name: string; size: number }) {
  const fileSize = useFileSize();
  const { icon: Icon, tone } = lookOf(name);
  return (
    <>
      <span
        aria-hidden
        className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block text-xs text-muted-foreground uppercase">
          {extensionOf(name)} · <span className="normal-case">{fileSize(size)}</span>
        </span>
      </span>
    </>
  );
}

/** Pictures first, then the other files, one per line. */
export function MessageFiles({ files }: { files: ShownFile[] }) {
  const t = useTranslations("messages");
  const [opened, setOpened] = useState<ShownFile | null>(null);
  const images = files.filter((f) => isImageType(f.mime) && f.url);
  const others = files.filter((f) => !images.includes(f));

  return (
    <div className="flex flex-col gap-1.5">
      {images.length > 0 && (
        <div className={cn("grid gap-1.5", images.length > 1 && "grid-cols-2")}>
          {images.map((file) => (
            <button
              key={file.key}
              type="button"
              onClick={() => setOpened(file)}
              aria-label={t("openImage", { name: file.name })}
              className="overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <Image
                src={file.url!}
                alt=""
                width={file.width ?? 320}
                height={file.height ?? 240}
                // Private, and already a reasonable size.
                unoptimized
                className={cn(
                  "transition-transform duration-300 hover:scale-[1.03]",
                  images.length > 1
                    ? "aspect-square w-full object-cover"
                    : "max-h-72 w-auto max-w-full object-cover"
                )}
              />
            </button>
          ))}
        </div>
      )}
      {others.map((file) => {
        const card =
          "flex w-64 max-w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-card-foreground";
        return file.url ? (
          <a
            key={file.key}
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              card,
              "outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring"
            )}
          >
            <FileLabel name={file.name} size={file.size} />
            <Download
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </a>
        ) : (
          <div key={file.key} className={card}>
            <FileLabel name={file.name} size={file.size} />
          </div>
        );
      })}

      <Dialog open={!!opened} onOpenChange={(open) => !open && setOpened(null)}>
        <DialogContent
          aria-describedby={undefined}
          className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-4xl"
        >
          <DialogHeader>
            <DialogTitle className="truncate pe-8 text-base">
              {opened?.name}
            </DialogTitle>
          </DialogHeader>
          {opened?.url && (
            <>
              <Image
                src={opened.url}
                alt={opened.name}
                width={opened.width ?? 1200}
                height={opened.height ?? 900}
                unoptimized
                className="mx-auto min-h-0 w-auto max-w-full shrink rounded-xl object-contain"
              />
              <Button asChild variant="outline" className="self-center">
                <a
                  href={
                    opened.url.startsWith("blob:")
                      ? opened.url
                      : `${opened.url}?download`
                  }
                  download={opened.name}
                >
                  <Download />
                  {t("download")}
                </a>
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
