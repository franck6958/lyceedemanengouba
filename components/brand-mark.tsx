import Image from "next/image";
import { EmblemSvg } from "@/components/emblem-svg";
import { cn } from "@/lib/utils";

/** The school's logo, simplified for small sizes, on a white tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-[0_8px_20px_-10px_rgb(124_92_220/70%)] ring-1 ring-black/10",
        className
      )}
    >
      <EmblemSvg className="size-[92%]" />
    </span>
  );
}

/** The complete crest with its lettering; needs about 6rem to be readable. */
export function SchoolCrest({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-32 shrink-0 rounded-2xl bg-white p-2.5 shadow-[0_8px_20px_-10px_rgb(124_92_220/70%)] ring-1 ring-black/10",
        className
      )}
    >
      <Image
        src="/logo-lycee.png"
        alt="Logo du Lycée du Manengouba"
        width={1000}
        height={790}
        loading="eager"
        unoptimized
        className="h-auto w-full"
      />
    </span>
  );
}
