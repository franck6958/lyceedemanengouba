import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

/** EDUBINKONGSAMBA monogram — a gradient tile with a graduation-cap glyph. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-grad-brand text-white shadow-[0_8px_20px_-10px_rgb(124_92_220/70%)]",
        className
      )}
    >
      <span
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(120%_120%_at_20%_0%,rgba(255,255,255,0.35),transparent_55%)]"
      />
      <GraduationCap className="relative size-[52%]" strokeWidth={2.25} />
    </span>
  );
}
