"use client";

import { useRef, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { inkToPng, STAMP_MAX_BYTES } from "@/lib/png";
import { saveStamp } from "./stamp-actions";

type Kind = "signature" | "seal";

/** The principal's signature and the school's seal, put on every roll of
 *  honour. */
export function StampsManager({
  images,
}: {
  /** Data addresses; null when not given yet. */
  images: Record<Kind, string | null>;
}) {
  const t = useTranslations("settings.stamps");
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("text")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Stamp kind="signature" image={images.signature} />
        <Stamp kind="seal" image={images.seal} />
      </div>
    </div>
  );
}

function Stamp({ kind, image }: { kind: Kind; image: string | null }) {
  const t = useTranslations("settings.stamps");
  const input = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const save = (file: File) =>
    startTransition(async () => {
      try {
        const png = await inkToPng(file);
        if (!png || png.size > STAMP_MAX_BYTES) {
          toast.error(t("invalid"));
          return;
        }
        const form = new FormData();
        form.set("kind", kind);
        form.set("image", new File([png], `${kind}.png`, { type: "image/png" }));
        const result = await saveStamp(form);
        if ("error" in result) toast.error(t("invalid"));
        else toast.success(t("saved"));
      } catch {
        toast.error(t("invalid"));
      }
    });

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <h3 className="font-semibold">{t(kind)}</h3>
      {/* The colour of the document, to judge the result on. */}
      <div className="grid h-32 place-items-center rounded-lg border bg-[#faf2cf] p-3 text-sm text-[#5c4c43]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={t(kind)} className="max-h-26 max-w-full object-contain" />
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
        aria-label={t(kind)}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) save(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={isPending}
        aria-label={`${t(image ? "replace" : "choose")} : ${t(kind)}`}
        onClick={() => input.current?.click()}
      >
        {isPending ? <LoaderCircle className="animate-spin" /> : <Upload />}
        {t(image ? "replace" : "choose")}
      </Button>
    </div>
  );
}
