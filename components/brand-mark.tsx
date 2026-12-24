import Image from "next/image";
import { EmblemSvg } from "@/components/emblem-svg";
import { cn } from "@/lib/utils";

/** The school's logo, simplified for small sizes, on a white tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded-lg bg-white p-1 shadow-[0_8px_20px_-10px_rgb(124_92_220/70%)] ring-1 ring-black/10",
        className
      )}
    >
      <EmblemSvg
        viewBox="228 152 589 480"
        className="aspect-[589/480] h-full w-auto"
      />
    </span>
  );
}

/** The complete crest with its lettering; needs about 100px to be readable. */
export function SchoolCrest({ width }: { width: number }) {
  return (
    <span
      className="inline-flex shrink-0 rounded-2xl bg-white p-2.5 shadow-[0_8px_20px_-10px_rgb(124_92_220/70%)] ring-1 ring-black/10"
      style={{ width }}
    >
      <Image
        src="/logo-lycee.png"
        alt="Logo du Lycée du Manengouba"
        width={1000}
        height={790}
        loading="eager"
        unoptimized
        style={{ width: "100%", height: "auto" }}
      />
    </span>
  );
}
