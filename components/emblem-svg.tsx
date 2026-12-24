import { EMBLEM } from "@/lib/emblem";

/**
 * The crest without its lettering, for small sizes. Plain attributes only: the
 * app icons render it through next/og as well.
 */
export function EmblemSvg({
  size,
  viewBox = "207 65 630 630",
  className,
}: {
  size?: number;
  viewBox?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      className={className}
      aria-hidden="true"
    >
      <path d={EMBLEM.mountain} fill="#1a1a1a" />
      <path d={EMBLEM.roof} fill="none" stroke="#ffffff" strokeWidth="9" />
      <path d={EMBLEM.wall} fill="none" stroke="#ffffff" strokeWidth="9" />
      <path d={EMBLEM.window} fill="none" stroke="#ffffff" strokeWidth="9" />
      <rect x="235" y="526" width="192" height="98" fill="#007a5e" />
      <rect x="427" y="526" width="191" height="98" fill="#ce1126" />
      <rect x="618" y="526" width="192" height="98" fill="#fcd116" />
      <path
        d={EMBLEM.star}
        fill="#fcd116"
        transform="translate(22.5 -7)"
      />
    </svg>
  );
}
