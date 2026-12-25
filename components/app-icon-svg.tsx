import { EMBLEM } from "@/lib/emblem";

/**
 * The installed app's icon: the crest's mountain and school in the site's
 * colours, standing on the flag. Plain attributes only: next/og renders it.
 *
 * "full" fills the square, for systems that cut their own shape: the drawing
 * then stays inside the central circle they all keep. "tile" has its own
 * rounded corners and a tighter framing.
 */
export function AppIconSvg({
  size,
  shape,
}: {
  size: number;
  shape: "full" | "tile";
}) {
  const side = shape === "full" ? 800 : 690;
  const left = 523.5 - side / 2;
  const top = shape === "full" ? -30 : 18;
  const flagTop = 508;
  const flagHeight = top + side - flagTop;
  // Fine lines blur on a browser tab: only the roof is drawn there.
  const small = size < 64;
  const uid = `app-icon-${shape}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`${left} ${top} ${side} ${side}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a978fa" />
          <stop offset="0.55" stopColor="#6d3fd1" />
          <stop offset="1" stopColor="#3b1a8f" />
        </linearGradient>
        <linearGradient id={`${uid}-rock`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e6dbff" />
        </linearGradient>
        <clipPath id={`${uid}-shape`}>
          <rect
            x={left}
            y={top}
            width={side}
            height={side}
            rx={shape === "tile" ? side * 0.225 : 0}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${uid}-shape)`}>
        <rect x={left} y={top} width={side} height={side} fill={`url(#${uid}-sky)`} />
        <circle cx="642" cy="222" r="92" fill="#ffd34d" fillOpacity="0.22" />
        <circle cx="642" cy="222" r="62" fill="#ffd34d" />
        <path d={EMBLEM.mountain} fill={`url(#${uid}-rock)`} />
        <path
          d={EMBLEM.roof}
          fill="none"
          stroke="#4c1fa8"
          strokeWidth={small ? 26 : 13}
          strokeLinejoin="round"
        />
        {!small && (
          <path d={EMBLEM.wall} fill="#4c1fa8" />
        )}
        {!small && <path d={EMBLEM.window} fill="#ffd34d" />}
        <rect x={left} y={flagTop} width={side} height={flagHeight} fill="#ce1126" />
        <rect x={left} y={flagTop} width={side / 2 - 96} height={flagHeight} fill="#007a5e" />
        <rect x="619.5" y={flagTop} width={side / 2 - 96} height={flagHeight} fill="#fcd116" />
        <path
          d={EMBLEM.star}
          fill="#fcd116"
          transform={`translate(${523.5 - 500 * 1.5} ${flagTop + flagHeight * 0.44 - 582 * 1.5}) scale(1.5)`}
        />
      </g>
    </svg>
  );
}
