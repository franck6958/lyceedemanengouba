// What an individual roll of honour shows and how it is drawn, shared by the
// PDF and the version on screen. Its look comes from the cover of the school's
// printed report booklet. No "server-only": the browser uses it too.
import { fitSize } from "@/lib/school-card";

export type HonourCertificate = {
  lastName: string;
  firstName: string;
  className: string;
  /** Null for classes without one (6ème to 3ème, Form 1 to Form 5). */
  series: string | null;
  average: number;
  termName: string;
  year: string;
  issuedOn: Date;
};

export const HONOUR_COLORS = {
  paper: "#faf2cf",
  ink: "#1d1519",
  soft: "#5c4c43",
  red: "#bf1e2d",
  green: "#0b7355",
  orange: "#e18b4c",
  bead: "#a98474",
  /** A light tint rather than transparency, which some printers get wrong. */
  watermark: "#f1e7c0",
  flag: ["#0b7355", "#bf1e2d", "#f0cc4b"],
} as const;

/** The initials stand for the school's full name, the banner for the short
 *  name it prints on its report booklet. */
export const HONOUR_SCHOOL = {
  name: "LYCÉE DU MANENGOUBA",
  nameEn: "GOVERNMENT HIGH SCHOOL MANENGOUBA",
  initials: "LM",
  banner: "LYMANKONG",
  motto: "DISCIPLINE – TRAVAIL – SUCCÈS",
} as const;

export const certificateAverage = (average: number) =>
  average.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const certificateDate = (date: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Douala",
  })
    .format(date)
    .replace(/^1 /, "1er ");

/**
 * The student's name, as large as the width allows. A name that would become
 * small on one line takes two of about the same length instead.
 */
export function layoutName(
  lastName: string,
  firstName: string,
  width: number,
  size: { one: number; two: number; min: number }
) {
  const words = `${lastName.toLocaleUpperCase("fr")} ${firstName}`
    .trim()
    .split(/\s+/);
  // The estimate is for a sans serif: capitals such as M are wider here.
  const fit = (text: string, max: number) => fitSize(text, width * 0.9, max, 1);
  const whole = words.join(" ");
  const single = fit(whole, size.one);
  if (single >= size.two || words.length === 1) {
    return { lines: [whole], size: Math.max(single, size.min) };
  }
  const best = words
    .slice(1)
    .map((_, i) => {
      const lines = [
        words.slice(0, i + 1).join(" "),
        words.slice(i + 1).join(" "),
      ];
      return { lines, size: Math.min(...lines.map((l) => fit(l, size.two))) };
    })
    .reduce((a, b) => (b.size > a.size ? b : a));
  return { ...best, size: Math.max(best.size, size.min) };
}

type Place = (x: number, y: number) => [number, number];

/** Draws in local coordinates, wherever `place` puts them. */
function pen(place: Place) {
  const at = (...points: number[]) => {
    const out: string[] = [];
    for (let i = 0; i < points.length; i += 2) {
      out.push(place(points[i], points[i + 1]).map((n) => n.toFixed(2)).join(" "));
    }
    return out.join(" ");
  };
  return {
    move: (x: number, y: number) => `M${at(x, y)}`,
    line: (...p: number[]) => `L${at(...p)}`,
    curve: (...p: number[]) => `C${at(...p)}`,
    circle(x: number, y: number, r: number) {
      const k = r * 0.5523;
      return (
        `M${at(x + r, y)}` +
        `C${at(x + r, y + k, x + k, y + r, x, y + r)}` +
        `C${at(x - k, y + r, x - r, y + k, x - r, y)}` +
        `C${at(x - r, y - k, x - k, y - r, x, y - r)}` +
        `C${at(x + k, y - r, x + r, y - k, x + r, y)}Z`
      );
    },
  };
}

/** The fan of petals of the cover, opening towards y = 0. */
function palmette(
  place: Place,
  cx: number,
  cy: number,
  length: number,
  turn = 0,
  angles = [-96, -72, -48, -24, 0, 24, 48, 72, 96]
) {
  return angles
    .map((degrees) => {
      const a = ((degrees + turn) * Math.PI) / 180;
      const p = pen((x, y) =>
        place(
          cx + x * Math.cos(a) + y * Math.sin(a),
          cy + x * Math.sin(a) - y * Math.cos(a)
        )
      );
      const from = length * 0.26;
      const to = length * (Math.abs(degrees) > 80 ? 0.86 : 1);
      const half = length * 0.135;
      return (
        p.move(0, from) +
        p.curve(half * 0.7, from + (to - from) * 0.4, half * 1.5, to, 0, to) +
        p.curve(-half * 1.5, to, -half * 0.7, from + (to - from) * 0.4, 0, from) +
        "Z"
      );
    })
    .join("");
}

/** The two crossed leaves between the fans. */
function leaves(place: Place, cx: number, band: number) {
  const p = pen((x, y) => place(cx + x * band, y * band));
  const leaf = (s: 1 | -1) =>
    p.move(s * 0.07, 0.62) +
    p.curve(s * 0.13, 0.42, s * 0.17, 0.25, s * 0.2, 0.05) +
    p.line(s * 0.39, 0.05) +
    p.curve(s * 0.35, 0.3, s * 0.31, 0.45, s * 0.2, 0.64) +
    "Z";
  return (
    leaf(1) +
    leaf(-1) +
    p.move(-0.12, 0.05) + p.line(0.12, 0.05) + p.line(0, 0.34) + "Z"
  );
}

/** One edge: fans and leaves in turn, above a row of beads. */
function edge(place: Place, length: number, band: number) {
  const count = Math.max(1, Math.round(length / (band * 1.8)));
  const step = length / count;
  let motif = "";
  let beads = "";
  for (let i = 0; i < count; i++) {
    const x = i * step;
    motif += leaves(place, x + step * 0.25, band);
    motif += palmette(place, x + step * 0.75, band * 0.62, band * 0.55);
    for (const at of [0.125, 0.375, 0.625, 0.875]) {
      beads += pen(place).circle(x + step * at, band * 0.83, band * 0.09);
    }
  }
  return { motif, beads };
}

/** The ornament of a frame drawn on a band already filled with ink. */
export function honourFrame(
  x: number,
  y: number,
  width: number,
  height: number,
  band: number
) {
  const right = x + width;
  const bottom = y + height;
  const sides = [
    edge((a, b) => [x + band + a, y + b], width - 2 * band, band),
    edge((a, b) => [right - b, y + band + a], height - 2 * band, band),
    edge((a, b) => [right - band - a, bottom - b], width - 2 * band, band),
    edge((a, b) => [x + b, bottom - band - a], height - 2 * band, band),
  ];
  const corners: Place[] = [
    (a, b) => [x + a, y + b],
    (a, b) => [right - b, y + a],
    (a, b) => [right - a, bottom - b],
    (a, b) => [x + b, bottom - a],
  ];
  return {
    motif:
      sides.map((s) => s.motif).join("") +
      corners
        .map((c) => palmette(c, band * 0.66, band * 0.66, band * 0.6, -45, [-60, -30, 0, 30, 60]))
        .join(""),
    beads:
      sides.map((s) => s.beads).join("") +
      corners.map((c) => pen(c).circle(band * 0.83, band * 0.83, band * 0.09)).join(""),
  };
}

/** A straight strip of the same ornament, for the phone. */
export const honourStrip = (length: number, band: number) =>
  edge((a, b) => [a, b], length, band);

const beadRing = () => {
  let d = "";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 2 * Math.PI;
    d += pen((x, y) => [x, y]).circle(
      100 + 87.5 * Math.sin(a),
      100 - 87.5 * Math.cos(a),
      3
    );
  }
  return d;
};

/**
 * The crest, on a 200 × 200 grid. The M is Mount Manengouba as on the cover,
 * with its flat summit and its lower peak; the foot of the L is the ground it
 * stands on.
 */
export const HONOUR_CREST = {
  viewBox: "0 0 200 200",
  disc: pen((x, y) => [x, y]).circle(100, 100, 97),
  field: pen((x, y) => [x, y]).circle(100, 100, 78),
  rim: pen((x, y) => [x, y]).circle(100, 100, 74),
  beads: beadRing(),
  letterL:
    "M43 50 H68 V55 H63 V117 H157 V131 H43 V126 H48 V55 H43 Z",
  letterM:
    "M70 112 L84 44 H96 L117 84 L133 62 L151 112 H136 L129 89 L116 107 L93 71 L84 112 Z",
  flag: [
    "M43 136 H81 V144 H43 Z",
    "M81 136 H119 V144 H81 Z",
    "M119 136 H157 V144 H119 Z",
  ],
  bannerFolds: "M8 160 H36 V186 H8 L17 173 Z M192 160 H164 V186 H192 L183 173 Z",
  banner: "M24 154 H176 V180 H24 Z",
} as const;
