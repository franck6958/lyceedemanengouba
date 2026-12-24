import type { CSSProperties } from "react";
import { PlayWhenSeen } from "@/components/play-when-seen";
import { cn } from "@/lib/utils";

/*
 * Morning at the school, at the foot of Mount Manengouba, after the crest: the
 * sun comes up, the classrooms light up, the flag is raised. Plays once, in
 * CSS (see "School scene" in globals.css); only the flag keeps waving.
 */

const vars = (values: Record<`--${string}`, string | number>) =>
  values as CSSProperties;
const after = (seconds: number) => vars({ "--delay": `${seconds}s` });

const WINDOWS = [112, 146, 242, 276];
const STRIPS = 12;
const STRIP = 48 / STRIPS;
const FLAG = ["#007a5e", "#ce1126", "#fcd116"];

/** Narrow strips, each a little behind the one before, make the cloth wave. */
const wave = (strip: number) =>
  vars({
    "--sway": `${(0.3 + strip * 0.16).toFixed(2)}px`,
    "--delay": `${(strip * 0.14 - 2).toFixed(2)}s`,
  });

function School() {
  return (
    <>
      <path d="M338 412V300" stroke="#ffffff" strokeWidth="4" />
      <g className="scene-hoist" style={after(1.9)}>
        <g transform="translate(340 302) scale(.76)">
          {Array.from({ length: STRIPS }, (_, i) => (
            <rect
              key={i}
              className="scene-wave"
              style={wave(i)}
              x={i * STRIP}
              // Reaches under the next strip, so that no seam shows.
              width={STRIP + (i < STRIPS - 1 ? 2 : 0)}
              height="32"
              fill={FLAG[Math.floor((i * FLAG.length) / STRIPS)]}
            />
          ))}
          <path
            className="scene-wave"
            style={wave((STRIPS - 1) / 2)}
            d="M24 9L25.8 14.2H31.2L26.8 17.4L28.4 22.6L24 19.4L19.6 22.6L21.2 17.4L16.8 14.2H22.2Z"
            fill="#fcd116"
          />
        </g>
      </g>
      <path d="M84 340L206 290L328 340V350H84Z" fill="#22005d" />
      <path d="M98 350H314V412H98Z" fill="#ffffff" />
      <path d="M98 350H314V358H98Z" fill="#d9cdef" />
      {WINDOWS.map((x, i) => (
        <g key={x}>
          <rect x={x} y="368" width="24" height="20" fill="#6338c4" />
          <rect
            className="scene-light"
            style={after(1.3 + i * 0.18)}
            x={x}
            y="368"
            width="24"
            height="20"
            fill="#ffc94d"
          />
        </g>
      ))}
      <path d="M190 412V374H222V412Z" fill="#22005d" />
    </>
  );
}

/** For phones: fills the top of the screen, sky included. Decorative. */
export function SchoolScene({ className }: { className?: string }) {
  return (
    <PlayWhenSeen className={className}>
      <svg
        aria-hidden="true"
        viewBox="0 0 412 440"
        preserveAspectRatio="xMidYMax slice"
        className="size-full"
      >
        <rect y="-600" width="412" height="1040" fill="#dccbff" />
        <circle
          className="scene-sun"
          style={vars({ "--delay": "0.3s", "--from": "150px" })}
          cx="316"
          cy="150"
          r="38"
          fill="#fff3c4"
        />
        <path
          className="scene-rise"
          d="M0 300C50 262 92 250 140 262C200 222 250 236 300 256C340 236 380 240 412 252V440H0Z"
          fill="#bfa5f5"
        />
        <g className="scene-rise" style={after(0.12)}>
          <path
            d="M0 372L78 296C104 270 112 214 130 176L176 172C192 208 214 258 246 284L268 268L300 300L336 304L412 368V440H0Z"
            fill="#6e45cc"
          />
          <path
            d="M176 172C192 208 214 258 246 284L268 268L300 300L336 304L412 368V440H236C222 350 186 262 160 173Z"
            fill="#54309f"
          />
        </g>
        <g className="scene-rise" style={after(0.24)}>
          <path
            d="M0 386C90 362 180 372 260 378C320 382 370 372 412 380V460H0Z"
            fill="#2e1467"
          />
          <School />
          <path d="M0 412H412V460H0Z" fill="#22005d" />
        </g>
      </svg>
    </PlayWhenSeen>
  );
}

/**
 * For wide screens: a landscape along the bottom of the hero. Drawn at a fixed
 * size around the mountain, with hills that run on past the sides. Decorative.
 */
export function SchoolLandscape({ className }: { className?: string }) {
  return (
    <PlayWhenSeen
      className={cn("relative h-[290px] overflow-hidden", className)}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 290"
        width="1440"
        height="290"
        className="absolute left-1/2 top-0 max-w-none -translate-x-1/2 overflow-visible"
      >
        <g
          className="scene-sun"
          style={vars({ "--delay": "0.3s", "--from": "150px" })}
        >
          <circle
            cx="826"
            cy="52"
            r="50"
            className="fill-[#ffd76a]/30 dark:fill-[#e9e3ff]/10"
          />
          <circle
            cx="826"
            cy="52"
            r="34"
            className="fill-[#ffcf57] dark:fill-[#e9e3ff]"
          />
        </g>
        <path
          className="scene-rise fill-[#d3c2fa] dark:fill-[#2b2450]"
          d="M-1400 150C-900 90 -160 208 0 156C160 104 300 128 440 100C560 78 620 104 700 92C860 70 960 118 1120 92C1260 72 1360 108 1440 100C1800 60 2300 150 2840 110V360H-1400Z"
        />
        <g className="scene-rise" style={after(0.12)}>
          <path
            className="fill-[#7d55d9] dark:fill-[#4a3191]"
            d="M280 310L430 196C520 156 590 122 640 62C660 36 672 20 690 12L742 8C764 38 800 94 856 130L900 110L960 162L1040 174L1260 310V360H280Z"
          />
          <path
            className="fill-[#6239b5] dark:fill-[#38236f]"
            d="M742 8C764 38 800 94 856 130L900 110L960 162L1040 174L1260 310V360H880L870 310C846 214 782 92 716 10Z"
          />
        </g>
        <g className="scene-rise" style={after(0.24)}>
          <path
            className="fill-[#3b1c80] dark:fill-[#231450]"
            d="M-1400 220C-900 230 -220 276 0 236C220 196 520 214 760 232C1000 248 1240 226 1440 214C1900 190 2300 250 2840 220V360H-1400Z"
          />
          <g transform="translate(262 -142)">
            <School />
          </g>
          <path
            className="fill-[#22005d] dark:fill-[#150a33]"
            d="M-1400 262H0C300 264 900 270 1440 258H2840V360H-1400Z"
          />
        </g>
      </svg>
    </PlayWhenSeen>
  );
}
