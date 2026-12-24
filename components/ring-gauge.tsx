import type { ReactNode } from "react";

/** A ring filled to `percent`, for dark panels; the figure goes inside. */
export function RingGauge({
  percent,
  children,
}: {
  percent: number;
  children: ReactNode;
}) {
  return (
    <div className="relative size-32 shrink-0 sm:size-36">
      <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          strokeWidth="8"
          className="stroke-white/20"
        />
        {percent > 0 && (
          <circle
            cx="50"
            cy="50"
            r="43"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            className="stroke-white"
          />
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </p>
    </div>
  );
}
