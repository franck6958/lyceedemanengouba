"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ImageUp, LoaderCircle, PenLine, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { inkToPng, STAMP_MAX_BYTES } from "@/lib/png";

type Kind = "signature" | "seal";
type Result = { error: string } | { success: true };

/** One signature or stamp: signed on the spot, or taken from a photo. */
export function StampField({
  kind,
  title,
  image,
  maxSide,
  save,
  remove,
  children,
}: {
  kind: Kind;
  title: string;
  /** Data address; null when not given yet. */
  image: string | null;
  maxSide?: number;
  save: (form: FormData) => Promise<Result>;
  remove?: (kind: Kind) => Promise<Result>;
  /** Between the picture and the buttons. */
  children?: ReactNode;
}) {
  const t = useTranslations("signatures");
  const input = useRef<HTMLInputElement>(null);
  const [signing, setSigning] = useState(false);
  const [isPending, startTransition] = useTransition();

  const store = (picture: Blob) =>
    startTransition(async () => {
      try {
        const png = await inkToPng(picture, maxSide);
        if (!png || png.size > STAMP_MAX_BYTES) {
          toast.error(t("invalid"));
          return;
        }
        const form = new FormData();
        form.set("kind", kind);
        form.set("image", new File([png], `${kind}.png`, { type: "image/png" }));
        const result = await save(form);
        if ("error" in result) {
          toast.error(t("invalid"));
          return;
        }
        toast.success(t("saved"));
        setSigning(false);
      } catch {
        toast.error(t("error"));
      }
    });

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {image && remove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isPending}
            aria-label={`${t("remove")} : ${title}`}
            title={t("remove")}
            onClick={() =>
              startTransition(async () => {
                try {
                  const result = await remove(kind);
                  if ("error" in result) toast.error(t("error"));
                  else toast.success(t("removed"));
                } catch {
                  toast.error(t("error"));
                }
              })
            }
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {/* The colour of paper, to judge the result on. */}
      <div className="grid h-32 place-items-center rounded-lg border bg-[#faf2cf] p-3 text-sm text-[#5c4c43]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={title} className="max-h-26 max-w-full object-contain" />
        ) : (
          t("empty")
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        className="sr-only"
        tabIndex={-1}
        aria-label={title}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be chosen again.
          event.target.value = "";
          if (file) store(file);
        }}
      />
      {children}
      <div className="mt-auto flex flex-wrap gap-2">
        {kind === "signature" && (
          <Button
            type="button"
            className="flex-1"
            disabled={isPending}
            onClick={() => setSigning(true)}
          >
            <PenLine />
            {t("signHere")}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={isPending}
          aria-label={`${t("import")} : ${title}`}
          onClick={() => input.current?.click()}
        >
          {isPending ? <LoaderCircle className="animate-spin" /> : <ImageUp />}
          {t("import")}
        </Button>
      </div>
      {kind === "signature" && (
        <SignaturePad
          open={signing}
          onOpenChange={setSigning}
          onSave={store}
          pending={isPending}
        />
      )}
    </div>
  );
}
