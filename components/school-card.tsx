import { UserRound } from "lucide-react";
import { EMBLEM } from "@/lib/emblem";
import {
  BLANK,
  CARD,
  CARD_COLORS as C,
  cardTexts,
  fitSize,
  type SchoolCard as Card,
} from "@/lib/school-card";
import { qrCode } from "@/lib/qr";
import { SCHOOL } from "@/lib/school";

/** Tenths of a millimetre on the card, whatever its width on screen. */
const u = (n: number) => `${(n / CARD.width) * 100}cqw`;

/** The school card on screen; school-cards-document.tsx draws the printed one. */
export function SchoolCard({ card }: { card: Card }) {
  const text = cardTexts(card);
  const qr = qrCode(card.checkUrl);
  const value = (content: string, width: number, size = 26) => (
    <dd
      className="font-bold wrap-break-word"
      style={{
        fontSize: u(fitSize(content, width, size, 17)),
        lineHeight: 1.2,
        color: content === BLANK ? "#b45309" : C.ink,
      }}
    >
      {content}
    </dd>
  );
  const label = (content: string) => (
    <dt
      className="font-medium"
      style={{ fontSize: u(17), lineHeight: 1.25, color: C.label }}
    >
      {content}
    </dt>
  );

  return (
    <div className="@container w-full print:hidden">
      <article
        aria-label={`${text.title} : ${card.lastName} ${card.firstName}`}
        className="relative overflow-hidden shadow-md ring-1 ring-black/10"
        style={{
          aspectRatio: `${CARD.width} / ${CARD.height}`,
          borderRadius: u(32),
          background: `linear-gradient(135deg, #ffffff 0%, ${C.paper} 55%, ${C.tint} 100%)`,
          color: C.ink,
        }}
      >
        <svg
          aria-hidden
          viewBox="230 150 590 375"
          className="absolute"
          style={{ right: 0, bottom: u(CARD.footer), width: u(560), opacity: 0.06 }}
        >
          <path d={EMBLEM.mountain} fill={C.via} />
        </svg>

        <header
          className="absolute inset-x-0 top-0 flex items-center text-white"
          style={{
            height: u(CARD.header),
            paddingInline: u(24),
            gap: u(20),
            background: `linear-gradient(90deg, ${C.from}, ${C.via} 55%, ${C.to})`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-lycee.png"
            alt=""
            className="shrink-0 bg-white object-contain"
            style={{
              width: u(124),
              height: u(102),
              padding: u(5),
              borderRadius: u(14),
            }}
          />
          <div className="min-w-0 flex-1">
            <p
              className="font-extrabold uppercase"
              style={{
                fontSize: u(fitSize(card.school.toUpperCase(), 410, 34, 22)),
                lineHeight: 1.15,
              }}
            >
              {card.school}
            </p>
            <p style={{ fontSize: u(18), lineHeight: 1.4 }}>{text.motto}</p>
          </div>
          <div className="shrink-0 text-right">
            <p
              className="rounded-full bg-white font-extrabold"
              style={{
                fontSize: u(20),
                lineHeight: 1.2,
                padding: `${u(7)} ${u(16)}`,
                color: C.from,
              }}
            >
              {text.title}
            </p>
            <p style={{ fontSize: u(16), marginTop: u(8), lineHeight: 1.2 }}>
              {text.year}
            </p>
          </div>
        </header>
        <div
          aria-hidden
          className="absolute inset-x-0 grid grid-cols-3"
          style={{ top: u(CARD.header), height: u(CARD.flag) }}
        >
          {C.flag.map((color) => (
            <span key={color} style={{ background: color }} />
          ))}
        </div>

        <div
          className="absolute text-center"
          style={{
            left: u(CARD.margin),
            top: u(CARD.photo.top),
            width: u(CARD.photo.width),
          }}
        >
          <div
            className="grid place-items-center overflow-hidden bg-white"
            style={{
              height: u(CARD.photo.height),
              borderRadius: u(18),
              border: `${u(5)} solid ${C.via}`,
              color: C.via,
            }}
          >
            {card.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.photoUrl}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <UserRound
                aria-hidden
                strokeWidth={1.2}
                className="opacity-40"
                style={{ width: u(150), height: u(150) }}
              />
            )}
          </div>
          <p
            className="font-bold"
            style={{
              fontSize: u(
                fitSize(`${text.matricule} ${card.matricule}`, 222, 18, 12)
              ),
              marginTop: u(12),
              lineHeight: 1.2,
            }}
          >
            <span className="font-medium" style={{ color: C.label }}>
              {text.matricule}
            </span>{" "}
            {card.matricule}
          </p>
        </div>

        <dl
          className="absolute flex flex-col"
          style={{
            left: u(CARD.left),
            top: u(CARD.photo.top - 4),
            width: u(CARD.info),
            gap: u(7),
          }}
        >
          <div>
            {label(text.name)}
            <dd style={{ lineHeight: 1.12 }}>
              <span
                className="block font-extrabold wrap-break-word uppercase"
                style={{
                  fontSize: u(
                    fitSize(card.lastName.toUpperCase(), CARD.info, 42, 26)
                  ),
                  color: C.from,
                }}
              >
                {card.lastName}
              </span>
              <span
                className="block font-bold wrap-break-word"
                style={{
                  fontSize: u(fitSize(card.firstName, CARD.info, 32, 22)),
                }}
              >
                {card.firstName}
              </span>
            </dd>
          </div>
          {text.rows.map((row, i) => (
            <div key={i} className="flex" style={{ gap: u(CARD.gap) }}>
              {row.map((cell) => (
                <div key={cell.label} style={{ width: u(cell.width) }}>
                  {label(cell.label)}
                  {value(cell.value, cell.width)}
                </div>
              ))}
            </div>
          ))}
        </dl>

        <svg
          role="img"
          aria-label={text.qr}
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          shapeRendering="crispEdges"
          className="absolute bg-white"
          style={{
            left: u(CARD.left + CARD.info - CARD.qr.size),
            top: u(CARD.qr.top),
            width: u(CARD.qr.size),
            height: u(CARD.qr.size),
            borderRadius: u(8),
          }}
        >
          <path d={qr.path} fill={C.ink} />
        </svg>

        <p
          className="absolute inset-x-0 bottom-0 grid place-items-center text-white"
          style={{
            height: u(CARD.footer),
            fontSize: u(16),
            background: C.from,
          }}
        >
          {card.lang === "en" ? SCHOOL.contactEn : SCHOOL.contactFr}
        </p>
      </article>
    </div>
  );
}
