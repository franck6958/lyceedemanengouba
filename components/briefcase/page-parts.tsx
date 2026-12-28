"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useObjectUrl } from "./use-object-url";

/** A hidden file field, opened by a button of ours. */
export function Picker({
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

/** A small page: just made in this browser, or already on the server. */
export function Thumb({
  blob = null,
  src,
  label,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  blob?: Blob | null;
  src?: string;
  label: string;
}) {
  const url = useObjectUrl(blob);
  const shown = url ?? src;
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "aspect-[3/4] w-full overflow-hidden rounded-xl border bg-white shadow-sm outline-none hover:border-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className
      )}
      {...props}
    >
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element -- private, or still in the browser
        <img src={shown} alt="" draggable={false} loading="lazy" className="size-full object-contain" />
      )}
    </button>
  );
}
