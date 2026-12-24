import { G, Path, Rect, Svg, Text } from "@react-pdf/renderer";

/**
 * The school's crest, redrawn as vectors from its printed report card so that
 * it stays sharp at any size.
 */

const INK = "#1a1a1a";
const CX = 500;
const CY = 490;

/** Helvetica-Bold advance widths (1/1000 em) of the letters used below. */
const WIDTHS: Record<string, number> = {
  A: 722, B: 722, C: 722, D: 722, E: 667, G: 778, I: 278, L: 611, M: 833,
  N: 722, O: 778, P: 667, R: 722, S: 667, T: 611, U: 722, V: 667, Y: 667,
  " ": 278, "-": 333,
};

/** Text along a circle, between two angles in degrees (0 = top). */
function ArcText({
  text,
  radius,
  from,
  to,
  size,
}: {
  text: string;
  radius: number;
  from: number;
  to: number;
  size: number;
}) {
  const letters = [...text];
  const total = letters.reduce((sum, c) => sum + WIDTHS[c], 0);
  const centers = letters.map((c, i) => {
    const before = letters.slice(0, i).reduce((sum, l) => sum + WIDTHS[l], 0);
    return from + ((before + WIDTHS[c] / 2) / total) * (to - from);
  });

  return (
    <>
      {letters.map((letter, i) => {
        if (letter === " ") return null;
        const rad = (centers[i] * Math.PI) / 180;
        const x = CX + radius * Math.sin(rad);
        const y = CY - radius * Math.cos(rad);
        return (
          <G key={i} transform={`translate(${x}, ${y}) rotate(${centers[i]})`}>
            <Text
              x={(-WIDTHS[letter] * size) / 2000}
              y={0}
              fill={INK}
              style={{ fontFamily: "Helvetica-Bold", fontSize: size }}
            >
              {letter}
            </Text>
          </G>
        );
      })}
    </>
  );
}

const line = { stroke: INK, strokeWidth: 9, fill: "none" };
const white = { stroke: "#ffffff", strokeWidth: 5, fill: "none" };

export function SchoolEmblem({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 0.79} viewBox="0 0 1000 790">
      {/* Frame */}
      <Path
        d="M120 765 L22 600 L33 390 A478 478 0 0 1 967 390 L978 600 L880 765"
        {...line}
      />
      <Path d="M148 645 L148 490 A352 352 0 0 1 852 490 L852 645" {...line} />
      <Path d="M33 390 L148 515" {...line} />
      <Path d="M967 390 L852 515" {...line} />

      <ArcText text="LYCEE DU MANENGOUBA" radius={382} from={-72} to={72} size={84} />
      <ArcText text="DISCIPLINE" radius={300} from={-70} to={-26} size={40} />
      <ArcText text="- TRAVAIL" radius={300} from={-5} to={29} size={40} />
      <ArcText text="- SUCCES" radius={300} from={35} to={70} size={40} />

      {/* Mount Manengouba and the school building */}
      <Path d="M382 163 L434 160 L500 297 L577 335 L593 305 L631 359 L665 359 L699 403 L722 404 L809 515 L238 506 L252 478 L263 477 L265 405 L339 330 Z" fill={INK} />
      <Path d="M248 490 L743 498 L707 464 L703 416 L500 304 L267 411" {...white} />
      <Path d="M286 476 L280 416 L511 323 L690 421 L688 476 L664 476 L658 435 L632 435 L637 481 Z" {...white} />
      <Path d="M302 476 L303 428 L382 429 L382 477" {...white} />
      <Text
        x={510}
        y={464}
        fill="#ffffff"
        textAnchor="middle"
        style={{ fontFamily: "Helvetica-Bold", fontSize: 36 }}
      >
        LYMANKONG
      </Text>

      {/* Flag */}
      <Rect x={148} y={525} width={235} height={120} fill="#007a5e" />
      <Rect x={383} y={525} width={234} height={120} fill="#ce1126" />
      <Rect x={617} y={525} width={235} height={120} fill="#fcd116" />
      <Path
        d="M500 551 L508 574 L533 574 L513 589 L520 612 L500 598 L480 612 L487 589 L467 574 L492 574 Z"
        fill="#fcd116"
      />
      <Path d="M148 525 L852 525 L852 645 L148 645 Z" {...line} />

      <Text
        x={500}
        y={702}
        fill={INK}
        textAnchor="middle"
        style={{ fontFamily: "Helvetica-Bold", fontSize: 46 }}
      >
        B.P. 47 / TEL : 233.49.15.22
      </Text>
      <Text
        x={500}
        y={752}
        fill={INK}
        textAnchor="middle"
        style={{ fontFamily: "Helvetica-Bold", fontSize: 46 }}
      >
        NKONGSAMBA
      </Text>
    </Svg>
  );
}
