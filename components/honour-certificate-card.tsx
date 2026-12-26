import localFont from "next/font/local";
import { Download } from "lucide-react";
import {
  HONOUR_COLORS as C,
  HONOUR_CREST as CREST,
  HONOUR_SCHOOL,
  certificateAverage,
  certificateDate,
  honourStrip,
  type HonourCertificate,
} from "@/lib/honour-certificate";
import { SCHOOL } from "@/lib/school";

const honourBlack = localFont({
  src: "../assets/fonts/ArchivoBlack-Regular.ttf",
  preload: false,
});
const honourSerif = localFont({
  src: "../assets/fonts/Tinos-Bold.ttf",
  preload: false,
});
const honourItalic = localFont({
  src: "../assets/fonts/Tinos-BoldItalic.ttf",
  preload: false,
});

const STRIP = { width: 430, band: 24 };
const strip = honourStrip(STRIP.width, STRIP.band);

/**
 * The roll of honour for a phone: a landscape A4 page would be unreadable at
 * that width, so the same elements are laid out again in a column.
 */
export function HonourCertificateCard({
  certificate: c,
  pdfHref,
  pdfLabel,
}: {
  certificate: HonourCertificate;
  pdfHref: string;
  pdfLabel: string;
}) {
  const details = [
    { label: "Classe", value: c.className },
    ...(c.series ? [{ label: "Série", value: c.series }] : []),
    { label: "Trimestre", value: c.termName },
    { label: "Année scolaire", value: c.year },
  ];
  return (
    <article
      className="mx-auto w-full max-w-md overflow-hidden rounded-2xl shadow-md"
      style={{ backgroundColor: C.paper, color: C.ink }}
    >
      <Strip />
      <div className="flex flex-col items-center px-5 pt-6 pb-7 text-center">
        <Crest />
        <p className={`${honourBlack.className} mt-3 text-lg leading-tight`}>
          {HONOUR_SCHOOL.name}
        </p>
        <h2
          className={`${honourBlack.className} mt-5 text-[clamp(1.5rem,8vw,2.1rem)] leading-tight`}
          style={{ color: C.red }}
        >
          TABLEAU D’HONNEUR
        </h2>
        <p className={`${honourItalic.className} text-lg`} style={{ color: C.red }}>
          Roll of Honour
        </p>
        <p className={`${honourItalic.className} mt-5 text-base`} style={{ color: C.soft }}>
          décerné à l’élève
        </p>
        <p
          className={`${honourSerif.className} mt-1 w-full text-[clamp(1.4rem,7.2vw,1.75rem)] leading-[1.15] wrap-break-word`}
        >
          <span className="block text-balance">
            {c.lastName.toLocaleUpperCase("fr")}
          </span>{" "}
          <span className="block text-balance">{c.firstName}</span>
        </p>

        <p
          className="mt-6 flex w-full items-center justify-between gap-3 px-4 py-3"
          style={{ backgroundColor: C.green, color: C.paper }}
        >
          <span className="text-start text-sm font-semibold">Moyenne obtenue</span>
          <span className={`${honourBlack.className} text-2xl whitespace-nowrap`}>
            {certificateAverage(c.average)} / 20
          </span>
        </p>
        <dl className="mt-3 grid w-full grid-cols-2 gap-3">
          {details.map(({ label, value }) => (
            <div
              key={label}
              className="border px-2 py-2.5 last:odd:col-span-2"
              style={{ borderColor: C.ink }}
            >
              <dt className="text-xs" style={{ color: C.soft }}>
                {label}
              </dt>
              <dd className="mt-0.5 text-base font-bold wrap-break-word">{value}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-5 text-sm" style={{ color: C.soft }}>
          Fait à {SCHOOL.city}, le {certificateDate(c.issuedOn)}
        </p>
        <a
          href={pdfHref}
          target="_blank"
          rel="noreferrer"
          className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold text-white outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          style={{ backgroundColor: C.red }}
        >
          <Download aria-hidden className="size-5" />
          {pdfLabel}
        </a>
      </div>
      <div className="rotate-180">
        <Strip />
      </div>
    </article>
  );
}

const Strip = () => (
  <svg
    viewBox={`0 0 ${STRIP.width} ${STRIP.band}`}
    className="block w-full"
    aria-hidden
  >
    <rect width={STRIP.width} height={STRIP.band} fill={C.ink} />
    <path d={strip.motif} fill={C.orange} />
    <path d={strip.beads} fill="none" stroke={C.bead} strokeWidth={0.7} />
  </svg>
);

const Crest = () => (
  <svg
    viewBox={CREST.viewBox}
    className="size-28"
    role="img"
    aria-label={HONOUR_SCHOOL.banner}
  >
    <path d={CREST.disc} fill={C.ink} />
    <path d={CREST.beads} fill={C.orange} />
    <path d={CREST.field} fill={C.paper} />
    <path d={CREST.rim} fill="none" stroke={C.ink} />
    <path d={CREST.letterL} fill={C.ink} />
    <path d={CREST.letterM} fill={C.ink} />
    {CREST.flag.map((d, i) => (
      <path key={d} d={d} fill={C.flag[i]} />
    ))}
    <path d={CREST.bannerFolds} fill="#8d1420" />
    <path d={CREST.banner} fill={C.red} />
    <text
      x={100}
      y={173}
      fill="#ffffff"
      textAnchor="middle"
      fontSize={17.5}
      className={honourBlack.className}
    >
      {HONOUR_SCHOOL.banner}
    </text>
  </svg>
);
