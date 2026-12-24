"use client";

import { useRef, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Camera, ImageUp, LoaderCircle, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { removePhoto, savePhoto } from "./photo-actions";

const SIZE = 400;

/** Centre square of the picture, as a small JPEG: phone photos weigh several MB. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext("2d")!;
    // JPEG has no transparency: without this, it would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE
    );
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
        "image/jpeg",
        0.85
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoEditor({
  photoUrl,
  initials,
}: {
  photoUrl: string | null;
  initials: string;
}) {
  const t = useTranslations("account.photo");
  const input = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const upload = (file: File) =>
    startTransition(async () => {
      let photo: Blob;
      try {
        photo = await toSquareJpeg(file);
      } catch {
        toast.error(t("unreadable"));
        return;
      }
      try {
        const formData = new FormData();
        formData.set("photo", photo, "photo.jpg");
        const result = await savePhoto(formData);
        if (result.error) throw new Error(result.error);
        toast.success(t("saved"));
      } catch {
        toast.error(t("error"));
      }
    });

  const remove = () =>
    startTransition(async () => {
      try {
        const result = await removePhoto();
        if (result.error) throw new Error(result.error);
        toast.success(t("removed"));
      } catch {
        toast.error(t("error"));
      }
    });

  const choose = () => input.current?.click();
  const label = t(photoUrl ? "edit" : "add");
  const button = (
    <button
      type="button"
      disabled={isPending}
      aria-label={label}
      title={label}
      onClick={photoUrl ? undefined : choose}
      className="group relative block rounded-3xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <UserAvatar
        photoUrl={photoUrl}
        initials={initials}
        className="size-24 rounded-3xl text-3xl ring-4 ring-card"
      />
      <span className="absolute -right-2 -bottom-2 grid size-9 place-items-center rounded-full border bg-card text-brand-ink shadow-sm transition-colors group-hover:bg-brand-soft">
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Camera className="size-4" />
        )}
      </span>
    </button>
  );

  return (
    <div className="-mt-12 w-fit shrink-0">
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be chosen again.
          event.target.value = "";
          if (file) upload(file);
        }}
      />
      {photoUrl ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={choose}>
              <ImageUp className="size-4" />
              {t("change")}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={remove}>
              <Trash2 className="size-4" />
              {t("remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        button
      )}
    </div>
  );
}
