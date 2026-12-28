"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  BadgeCheck,
  Camera,
  FileText,
  FileUp,
  ImageIcon,
  ListChecks,
  type LucideIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ExamFile } from "@/lib/briefcase/handoff";
import { MAX_EXAM_PAGES } from "@/lib/briefcase/rules";
import { EXAM_PARTS, type ExamPart } from "@/lib/briefcase/types";
import { cn } from "@/lib/utils";
import { IMAGE_ACCEPT, PDF_ACCEPT, sortFiles } from "./files";
import { PageCamera } from "./page-camera";
import { Picker } from "./page-parts";

export const PARTS: Record<ExamPart, { icon: LucideIcon; chip: string }> = {
  paper: { icon: FileText, chip: "chip-lavender" },
  correction: { icon: BadgeCheck, chip: "chip-mint" },
  marking: { icon: ListChecks, chip: "chip-aqua" },
};

/** The paper, the correction and the marking scheme of an exam not saved yet:
 *  they stay in the browser until it is. */
export function ExamFiles({
  files,
  onChange,
}: {
  files: ExamFile[];
  onChange: (change: (before: ExamFile[]) => ExamFile[]) => void;
}) {
  const t = useTranslations("exams");
  const tBriefcase = useTranslations("briefcase");
  const [camera, setCamera] = useState<ExamPart | null>(null);
  const full = files.length >= MAX_EXAM_PAGES;

  const add = (part: ExamPart, chosen: Omit<ExamFile, "id" | "part">[]) => {
    if (files.length + chosen.length > MAX_EXAM_PAGES) {
      toast.error(t("errors.too_many_pages"));
      return;
    }
    onChange((before) => [
      ...before,
      ...chosen.map((f) => ({ ...f, id: crypto.randomUUID(), part })),
    ]);
  };
  const addFiles = (part: ExamPart, chosen: File[]) => {
    const { batches, refused } = sortFiles(chosen);
    for (const name of refused) toast.error(tBriefcase("refused", { name }));
    const accepted = batches.flatMap(({ kind, files: batch }) => {
      if (kind === "office") {
        toast.error(t("noOffice", { name: batch[0].name }));
        return [];
      }
      const as = kind === "pdf" ? ("pdf" as const) : ("image" as const);
      return batch.map((f) => ({ kind: as, blob: f, name: f.name }));
    });
    if (accepted.length > 0) add(part, accepted);
  };

  return (
    <>
      <ul className="flex flex-col gap-3">
        {EXAM_PARTS.map((part) => (
          <PartFiles
            key={part}
            part={part}
            files={files.filter((f) => f.part === part)}
            full={full}
            onCamera={() => setCamera(part)}
            onFiles={(chosen) => addFiles(part, chosen)}
            onPhotos={(photos) =>
              add(part, photos.map((blob) => ({ kind: "photo", blob, name: "" })))
            }
            onRemove={(id) => onChange((before) => before.filter((f) => f.id !== id))}
          />
        ))}
      </ul>
      {camera && (
        <PageCamera
          count={files.filter((f) => f.part === camera).length}
          full={full}
          onShot={(blob) => add(camera, [{ kind: "photo", blob, name: "" }])}
          onPhone={() => {
            document.getElementById(`exam-new-photo-${camera}`)?.click();
            setCamera(null);
          }}
          onClose={() => setCamera(null)}
        />
      )}
    </>
  );
}

function PartFiles({
  part,
  files,
  full,
  onCamera,
  onFiles,
  onPhotos,
  onRemove,
}: {
  part: ExamPart;
  files: ExamFile[];
  full: boolean;
  onCamera: () => void;
  onFiles: (files: File[]) => void;
  onPhotos: (photos: File[]) => void;
  onRemove: (id: string) => void;
}) {
  const t = useTranslations("exams");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { icon: Icon, chip } = PARTS[part];
  const nameOf = (f: ExamFile) =>
    f.name ||
    t("photoNumber", {
      number: files.filter((x) => x.kind === "photo").findIndex((x) => x.id === f.id) + 1,
    });
  return (
    <li
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const dropped = [...e.dataTransfer.files];
        if (dropped.length > 0 && !full) onFiles(dropped);
      }}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border-2 border-dashed border-primary/50 bg-brand-soft/60 p-4 transition-colors",
        files.length > 0 && "border-solid border-border bg-card",
        over && "border-brand-ink bg-primary/20"
      )}
    >
      <div className="flex items-center gap-3">
        <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-bold">{t(`parts.${part}`)}</h3>
          <p className="text-muted-foreground">{t(`partHints.${part}`)}</p>
        </div>
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {files.map((f) => {
            const Kind = f.kind === "pdf" ? FileText : ImageIcon;
            return (
              <li key={f.id} className="flex items-center gap-3 ps-3">
                <Kind aria-hidden className="size-4 shrink-0 text-brand-ink" />
                <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(f)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={t("removeFile", { name: nameOf(f) })}
                  onClick={() => onRemove(f.id)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {!full && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1.5 bg-card px-2"
            aria-label={`${t(`parts.${part}`)} : ${t("file")}`}
            onClick={() => input.current?.click()}
          >
            <FileUp aria-hidden />
            {t("file")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1.5 bg-card px-2"
            aria-label={`${t(`parts.${part}`)} : ${t("photo")}`}
            onClick={onCamera}
          >
            <Camera aria-hidden />
            {t("photo")}
          </Button>
        </div>
      )}
      <Picker ref={input} accept={`${IMAGE_ACCEPT},${PDF_ACCEPT}`} multiple onFiles={onFiles} />
      <Picker
        id={`exam-new-photo-${part}`}
        accept={IMAGE_ACCEPT}
        capture="environment"
        onFiles={onPhotos}
      />
    </li>
  );
}
