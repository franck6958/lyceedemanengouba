"use client";

import { useEffect, useMemo, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toJpeg } from "@/lib/jpeg";

/** Twice what the card prints, in the proportions of its frame. */
const WIDTH = 360;
const HEIGHT = 480;

/** The identity photo of the school card, framed as it will be printed. */
export function StudentPhotoField({
  current,
  photo,
  onChange,
}: {
  /** Address of the saved photo. */
  current: string | null;
  /** The new one; null once removed, undefined while unchanged. */
  photo: Blob | null | undefined;
  onChange: (photo: Blob | null) => void;
}) {
  const t = useTranslations("students");
  const input = useRef<HTMLInputElement>(null);
  const preview = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo]
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );
  const shown = photo === undefined ? current : preview;

  const choose = async (file: File) => {
    try {
      onChange(await toJpeg(file, WIDTH, HEIGHT, 0.3));
    } catch {
      toast.error(t("photo.unreadable"));
    }
  };

  return (
    <div className="flex items-center gap-4">
      <span className="grid aspect-3/4 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border bg-brand-soft text-brand-ink">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" className="size-full object-cover" />
        ) : (
          <UserRound aria-hidden className="size-8 opacity-60" />
        )}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{t("photo.label")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("photo.hint")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => input.current?.click()}
          >
            {t(shown ? "photo.change" : "photo.choose")}
          </Button>
          {shown && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => onChange(null)}
            >
              {t("photo.remove")}
            </Button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be chosen again.
          event.target.value = "";
          if (file) void choose(file);
        }}
      />
    </div>
  );
}
