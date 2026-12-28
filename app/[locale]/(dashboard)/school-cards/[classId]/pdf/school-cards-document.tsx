import {
  Circle,
  Defs,
  Document,
  Image as Picture,
  LinearGradient,
  Page,
  Path,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { EMBLEM } from "@/lib/emblem";
import {
  CARD,
  CARD_COLORS as C,
  cardTexts,
  fitSize,
  type SchoolCard,
} from "@/lib/school-card";
import { qrCode } from "@/lib/qr";
import { SCHOOL } from "@/lib/school";
import { SchoolEmblem } from "../../../students/[id]/report-card/school-emblem";

/** Tenths of a millimetre to points. */
const u = (n: number) => (n * 72) / 254;

const BOLD = "Helvetica-Bold";
const A4 = { width: 2100, height: 2970 };
const COLUMNS = 2;
const ROWS = 5;
/** Between two cards: room to cut. */
const GAP = 30;
const LEFT = (A4.width - COLUMNS * CARD.width - (COLUMNS - 1) * GAP) / 2;
const TOP = (A4.height - ROWS * CARD.height - (ROWS - 1) * GAP) / 2;

/** Names are never cut with a hyphen. */
const whole = (word: string) => [word];

export type PrintedCard = SchoolCard & { photo: Buffer | null };

/** Sheets of ten cards at their real size, to cut along the grey line. */
export function SchoolCardsDocument({
  title,
  cards,
  seal,
  signature,
  others,
}: {
  title: string;
  cards: PrintedCard[];
  /** For those who may use it only. */
  seal?: Buffer;
  /** The principal's signature and other stamps, under the same rule. */
  signature?: Buffer;
  others: Buffer[];
}) {
  const perPage = COLUMNS * ROWS;
  const pages = Array.from({ length: Math.ceil(cards.length / perPage) }, (_, i) =>
    cards.slice(i * perPage, (i + 1) * perPage)
  );
  return (
    <Document title={title}>
      {pages.map((page, i) => (
        <Page key={i} size="A4" style={{ fontFamily: "Helvetica" }}>
          {page.map((card, j) => (
            <View
              key={card.studentId}
              style={{
                position: "absolute",
                left: u(LEFT + (j % COLUMNS) * (CARD.width + GAP)),
                top: u(TOP + Math.floor(j / COLUMNS) * (CARD.height + GAP)),
                width: u(CARD.width),
                height: u(CARD.height),
              }}
            >
              <Card card={card} seal={seal} signature={signature} others={others} />
            </View>
          ))}
        </Page>
      ))}
    </Document>
  );
}

function Card({
  card,
  seal,
  signature,
  others,
}: {
  card: PrintedCard;
  seal?: Buffer;
  signature?: Buffer;
  others: Buffer[];
}) {
  const signed = Boolean(signature) || others.length > 0;
  const text = cardTexts(card, signed);
  const qr = qrCode(card.checkUrl);
  const school = card.school.toUpperCase();
  const lastName = card.lastName.toUpperCase();
  const matricule = `${text.matricule} ${card.matricule}`;
  const label = (content: string) => (
    <Text style={{ fontSize: u(17), lineHeight: 1.25, color: C.label }}>
      {content}
    </Text>
  );

  return (
    <>
      <Background />

      <View
        style={{
          position: "absolute",
          left: u(24),
          top: u(11),
          width: u(124),
          height: u(102),
          borderRadius: u(14),
          backgroundColor: "#ffffff",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SchoolEmblem width={u(114)} />
      </View>
      <View
        style={{
          position: "absolute",
          left: u(168),
          top: 0,
          width: u(420),
          height: u(CARD.header),
          justifyContent: "center",
          color: "#ffffff",
        }}
      >
        <Text
          hyphenationCallback={whole}
          style={{
            fontFamily: BOLD,
            fontSize: u(fitSize(school, 410, 34, 22)),
            lineHeight: 1.15,
          }}
        >
          {school}
        </Text>
        <Text style={{ fontSize: u(18), lineHeight: 1.4 }}>{text.motto}</Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: u(24),
          top: 0,
          height: u(CARD.header),
          alignItems: "flex-end",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            fontFamily: BOLD,
            fontSize: u(20),
            lineHeight: 1.2,
            paddingTop: u(8),
            paddingBottom: u(5),
            paddingHorizontal: u(16),
            borderRadius: u(19),
            backgroundColor: "#ffffff",
            color: C.from,
          }}
        >
          {text.title}
        </Text>
        <Text
          style={{
            fontSize: u(16),
            lineHeight: 1.2,
            marginTop: u(8),
            color: "#ffffff",
          }}
        >
          {text.year}
        </Text>
      </View>

      <View
        style={{
          position: "absolute",
          left: u(CARD.margin),
          top: u(CARD.photo.top),
          width: u(CARD.photo.width),
        }}
      >
        <View
          style={{
            height: u(CARD.photo.height),
            borderRadius: u(18),
            borderWidth: u(5),
            borderColor: C.via,
            backgroundColor: "#ffffff",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {card.photo ? (
            <Picture
              src={{ data: card.photo, format: "jpg" }}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: u(13),
              }}
            />
          ) : (
            <Svg width={u(150)} height={u(150)} viewBox="0 0 24 24">
              <Circle cx={12} cy={8} r={5} fill="none" stroke={C.via} strokeWidth={0.8} strokeOpacity={0.4} />
              <Path d="M20 21a8 8 0 0 0-16 0" fill="none" stroke={C.via} strokeWidth={0.8} strokeOpacity={0.4} />
            </Svg>
          )}
        </View>
        <Text
          style={{
            fontSize: u(fitSize(matricule, 222, 18, 12)),
            lineHeight: 1.2,
            marginTop: u(12),
            textAlign: "center",
            color: C.label,
          }}
        >
          {text.matricule}{" "}
          <Text style={{ fontFamily: BOLD, color: C.ink }}>{card.matricule}</Text>
        </Text>
      </View>

      <View
        style={{
          position: "absolute",
          left: u(CARD.left),
          top: u(CARD.photo.top - 4),
          width: u(CARD.info),
          gap: u(signed ? 4 : 7),
        }}
      >
        <View>
          {label(text.name)}
          <Text
            hyphenationCallback={whole}
            style={{
              fontFamily: BOLD,
              fontSize: u(fitSize(lastName, CARD.info, 42, 26)),
              lineHeight: 1.12,
              color: C.from,
            }}
          >
            {lastName}
          </Text>
          <Text
            hyphenationCallback={whole}
            style={{
              fontFamily: BOLD,
              fontSize: u(fitSize(card.firstName, CARD.info, 32, 22)),
              lineHeight: 1.12,
              color: C.ink,
            }}
          >
            {card.firstName}
          </Text>
        </View>
        {text.rows.map((row, i) => (
          <View key={i} style={{ flexDirection: "row", gap: u(CARD.gap) }}>
            {row.map((cell) => (
              <View key={cell.label} style={{ width: u(cell.width) }}>
                {label(cell.label)}
                <Text
                  hyphenationCallback={whole}
                  style={{
                    fontFamily: BOLD,
                    // On two lines at most, or the class would reach the footer.
                    fontSize: u(
                      fitSize(
                        cell.value,
                        cell.width,
                        26,
                        fitSize(cell.value, cell.width * 1.7, 17, 11)
                      )
                    ),
                    lineHeight: 1.2,
                    color: C.ink,
                  }}
                >
                  {cell.value}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>

      {/* Across the corner of the photo, so that it cannot be changed. */}
      {seal && (
        <Picture
          src={{ data: seal, format: "png" }}
          style={{
            position: "absolute",
            left: u(150),
            top: u(CARD.photo.top + CARD.photo.height - 124),
            width: u(130),
            height: u(130),
            objectFit: "contain",
          }}
        />
      )}

      {/* Above the QR code, which must stay easy to scan. */}
      {others.length > 0 && (
        <View
          style={{
            position: "absolute",
            left: u(CARD.stamps.left),
            top: u(CARD.stamps.top),
            width: u(CARD.stamps.width),
            height: u(CARD.stamps.height),
            flexDirection: "row",
            justifyContent: "center",
            gap: u(4),
          }}
        >
          {others.map((data, i) => (
            <Picture
              key={i}
              src={{ data, format: "png" }}
              style={{ flex: 1, height: "100%", objectFit: "contain" }}
            />
          ))}
        </View>
      )}
      {/* Over the stamps, as by hand: there is no other place for it. */}
      {signature && (
        <Picture
          src={{ data: signature, format: "png" }}
          style={{
            position: "absolute",
            left: u(CARD.stamps.left),
            top: u(CARD.stamps.top),
            width: u(CARD.stamps.width),
            height: u(CARD.stamps.height),
            objectFit: "contain",
          }}
        />
      )}

      <Svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        style={{
          position: "absolute",
          left: u(CARD.left + CARD.info - CARD.qr.size),
          top: u(CARD.qr.top),
          width: u(CARD.qr.size),
          height: u(CARD.qr.size),
        }}
      >
        <Rect x={0} y={0} width={qr.size} height={qr.size} fill="#ffffff" />
        <Path d={qr.path} fill={C.ink} />
      </Svg>

      <View
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          width: u(CARD.width),
          height: u(CARD.footer),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: u(16), color: "#ffffff" }}>
          {card.lang === "en" ? SCHOOL.contactEn : SCHOOL.contactFr}
        </Text>
      </View>

      {/* Where to cut, over everything else. */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: u(CARD.width),
          height: u(CARD.height),
          borderWidth: 0.4,
          borderColor: "#a1a1aa",
        }}
      />
    </>
  );
}

function Background() {
  const { width, height, header, flag, footer } = CARD;
  return (
    <Svg
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: u(width),
        height: u(height),
      }}
    >
      <Defs>
        <LinearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" />
          <Stop offset="0.55" stopColor={C.paper} />
          <Stop offset="1" stopColor={C.tint} />
        </LinearGradient>
        <LinearGradient id="header" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={C.from} />
          <Stop offset="0.55" stopColor={C.via} />
          <Stop offset="1" stopColor={C.to} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#paper)" />
      <Path
        d={EMBLEM.mountain}
        fill={C.via}
        fillOpacity={0.06}
        transform={`translate(78, ${height - footer - 498}) scale(0.949)`}
      />
      <Rect x={0} y={0} width={width} height={header} fill="url(#header)" />
      {C.flag.map((color, i) => (
        <Rect
          key={color}
          x={(i * width) / 3}
          y={header}
          width={width / 3}
          height={flag}
          fill={color}
        />
      ))}
      <Rect x={0} y={height - footer} width={width} height={footer} fill={C.from} />
    </Svg>
  );
}
