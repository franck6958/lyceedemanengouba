import path from "node:path";
import type { ReactNode } from "react";
import {
  Document,
  Font,
  Image as Picture,
  Page,
  Path,
  Rect,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import {
  HONOUR_COLORS as C,
  HONOUR_CREST as CREST,
  HONOUR_SCHOOL,
  certificateAverage,
  certificateDate,
  honourFrame,
  layoutName,
  type HonourCertificate,
} from "@/lib/honour-certificate";
import { SCHOOL } from "@/lib/school";

// Embedded, so that any printer gets the same letters.
const font = (file: string) =>
  path.join(process.cwd(), "assets", "fonts", file);
Font.register({ family: "Honour Black", src: font("ArchivoBlack-Regular.ttf") });
Font.register({ family: "Honour Sans", src: font("Arimo-Bold.ttf") });
Font.register({ family: "Honour Serif", src: font("Tinos-Bold.ttf") });
Font.register({ family: "Honour Italic", src: font("Tinos-BoldItalic.ttf") });

const BLACK = "Honour Black";
const SANS = "Honour Sans";
const SERIF = "Honour Serif";
const ITALIC = "Honour Italic";

/** A4 landscape, in points. The frame keeps 6 mm clear: office printers
 *  cannot print closer to the edge. */
const PAGE = { width: 841.89, height: 595.28 };
const EDGE = 17;
const BAND = 29;
const INNER = {
  x: EDGE + BAND,
  y: EDGE + BAND,
  width: PAGE.width - 2 * (EDGE + BAND),
  height: PAGE.height - 2 * (EDGE + BAND),
};
const FRAME = honourFrame(
  EDGE,
  EDGE,
  PAGE.width - 2 * EDGE,
  PAGE.height - 2 * EDGE,
  BAND
);
const FOOTER = 25;
const NAME_WIDTH = 640;

export function HonourCertificateDocument({
  title,
  certificates,
  signature,
  seal,
  others = [],
}: {
  title: string;
  /** One page each. */
  certificates: HonourCertificate[];
  /** Scans of the principal's signature and of the seal, on a transparent
   *  background. Without them their places stay empty, to sign by hand. */
  signature?: Buffer;
  seal?: Buffer;
  /** The principal's other stamps, between the seal and the signature. */
  others?: Buffer[];
}) {
  return (
    <Document title={title} author={HONOUR_SCHOOL.name} language="fr">
      {certificates.map((certificate, i) => (
        <CertificatePage
          key={i}
          certificate={certificate}
          signature={signature}
          seal={seal}
          others={others}
        />
      ))}
    </Document>
  );
}

function CertificatePage({
  certificate: c,
  signature,
  seal,
  others,
}: {
  certificate: HonourCertificate;
  signature?: Buffer;
  seal?: Buffer;
  others: Buffer[];
}) {
  const name = layoutName(c.lastName, c.firstName, NAME_WIDTH, {
    one: 40,
    two: 30,
    min: 14,
  });
  return (
    <Page size="A4" orientation="landscape" style={{ color: C.ink }}>
      <Backdrop />

      <Block top={INNER.y + 20} height={96}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            paddingHorizontal: 30,
          }}
        >
          <Authority
            lines={[
              "RÉPUBLIQUE DU CAMEROUN",
              "Paix – Travail – Patrie",
              "MINISTÈRE DES ENSEIGNEMENTS SECONDAIRES",
              "DÉLÉGATION RÉGIONALE DU LITTORAL",
              "DÉLÉGATION DÉPARTEMENTALE DU MOUNGO",
            ]}
          />
          <Authority
            lines={[
              "REPUBLIC OF CAMEROON",
              "Peace – Work – Fatherland",
              "MINISTRY OF SECONDARY EDUCATION",
              "REGIONAL DELEGATION OF LITTORAL",
              "DIVISIONAL DELEGATION OF MUNGO",
            ]}
          />
        </View>
      </Block>

      <View
        style={{
          position: "absolute",
          top: INNER.y + 14,
          left: PAGE.width / 2 - 51,
        }}
      >
        <Crest size={102} />
      </View>

      <Block top={INNER.y + 123} height={38}>
        <Text style={{ fontFamily: BLACK, fontSize: 19, lineHeight: 1.15 }}>
          {HONOUR_SCHOOL.name}
        </Text>
        <Text style={{ fontFamily: SANS, fontSize: 7.5, letterSpacing: 1.1, marginTop: 1 }}>
          {HONOUR_SCHOOL.nameEn}
        </Text>
      </Block>

      <Block top={INNER.y + 168} height={78}>
        <Text
          style={{
            fontFamily: BLACK,
            fontSize: 47,
            letterSpacing: 0.5,
            lineHeight: 1.1,
            color: C.red,
          }}
        >
          {"TABLEAU D’HONNEUR"}
        </Text>
        <Text style={{ fontFamily: ITALIC, fontSize: 18, color: C.red, lineHeight: 1.1 }}>
          Roll of Honour
        </Text>
      </Block>

      <Block top={INNER.y + 249} height={20}>
        <Text style={{ fontFamily: ITALIC, fontSize: 12.5, color: C.soft }}>
          {"décerné à l’élève"}
        </Text>
      </Block>

      {/* Same height for one line or two: nothing below ever moves. */}
      <Block top={INNER.y + 268} height={68} center>
        {name.lines.map((line) => (
          <Text
            key={line}
            hyphenationCallback={(word) => [word]}
            style={{ fontFamily: SERIF, fontSize: name.size, lineHeight: 1.05 }}
          >
            {line}
          </Text>
        ))}
      </Block>

      <Results certificate={c} />

      <View
        style={{
          position: "absolute",
          top: INNER.y + 405,
          left: INNER.x + 44,
          width: 230,
          fontFamily: SANS,
          fontSize: 10,
        }}
      >
        <Text>{`Fait à ${SCHOOL.city},`}</Text>
        <Text style={{ marginTop: 3 }}>{`le ${certificateDate(c.issuedOn)}`}</Text>
      </View>

      <View
        style={{
          position: "absolute",
          top: INNER.y + 397,
          // In the middle, unless the other stamps need its place.
          left: others.length > 0 ? INNER.x + 186 : PAGE.width / 2 - 32,
          width: 64,
          height: 64,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 32,
          ...(seal ? {} : { border: `0.7pt dashed ${C.bead}` }),
        }}
      >
        {seal ? (
          <Picture src={{ data: seal, format: "png" }} style={{ width: 64, height: 64, objectFit: "contain" }} />
        ) : (
          <Text style={{ fontFamily: SANS, fontSize: 7.5, color: C.bead }}>Cachet</Text>
        )}
      </View>

      {others.length > 0 && (
        <View
          style={{
            position: "absolute",
            top: INNER.y + 403,
            left: INNER.x + 262,
            width: 250,
            height: 52,
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
          }}
        >
          {others.map((data, i) => (
            <Picture
              key={i}
              src={{ data, format: "png" }}
              style={{ flex: 1, maxWidth: 110, height: 52, objectFit: "contain" }}
            />
          ))}
        </View>
      )}

      <View
        style={{
          position: "absolute",
          top: INNER.y + 405,
          left: INNER.x + INNER.width - 44 - 190,
          width: 190,
          alignItems: "center",
        }}
      >
        <Text style={{ fontFamily: SANS, fontSize: 10 }}>Le Proviseur</Text>
        <View style={{ height: 44, justifyContent: "center" }}>
          {signature && (
            <Picture src={{ data: signature, format: "png" }} style={{ width: 130, height: 42, objectFit: "contain" }} />
          )}
        </View>
        <View style={{ width: 150, height: 0.7, backgroundColor: C.ink }} />
      </View>

      <View
        style={{
          position: "absolute",
          left: INNER.x,
          top: INNER.y + INNER.height - FOOTER,
          width: INNER.width,
          height: FOOTER,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: C.green,
        }}
      >
        <Text style={{ fontFamily: SANS, fontSize: 9.5, letterSpacing: 2.4, color: C.paper }}>
          {HONOUR_SCHOOL.motto}
        </Text>
      </View>
    </Page>
  );
}

/** A centred block across the page, at a fixed place. */
function Block({
  top,
  height,
  center,
  children,
}: {
  top: number;
  height: number;
  center?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        position: "absolute",
        top,
        left: INNER.x,
        width: INNER.width,
        height,
        textAlign: "center",
        justifyContent: center ? "center" : "flex-start",
      }}
    >
      {children}
    </View>
  );
}

function Authority({ lines: [state, motto, ...offices] }: { lines: string[] }) {
  return (
    <View style={{ width: 220, alignItems: "center", fontFamily: SANS, fontSize: 7 }}>
      <Text style={{ fontSize: 8 }}>{state}</Text>
      <Text style={{ fontFamily: ITALIC, fontSize: 8, marginTop: 2 }}>{motto}</Text>
      {offices.map((office) => (
        <View key={office} style={{ alignItems: "center" }}>
          <View style={{ width: 34, height: 0.6, backgroundColor: C.ink, marginVertical: 4 }} />
          <Text>{office}</Text>
        </View>
      ))}
    </View>
  );
}

/** The boxes of the cover, with the average set apart. */
function Results({ certificate: c }: { certificate: HonourCertificate }) {
  const boxes = [
    { label: "CLASSE", value: c.className, width: 132 },
    ...(c.series ? [{ label: "SÉRIE", value: c.series, width: 84 }] : []),
    {
      label: "MOYENNE OBTENUE",
      value: `${certificateAverage(c.average)} / 20`,
      width: 142,
      strong: true,
    },
    { label: "TRIMESTRE", value: c.termName, width: 142 },
    { label: "ANNÉE SCOLAIRE", value: c.year, width: 126 },
  ];
  return (
    <View
      style={{
        position: "absolute",
        top: INNER.y + 345,
        left: INNER.x,
        width: INNER.width,
        flexDirection: "row",
        justifyContent: "center",
        gap: 9,
      }}
    >
      {boxes.map(({ label, value, width, strong }) => (
        <View
          key={label}
          style={{
            width,
            height: 41,
            alignItems: "center",
            justifyContent: "center",
            border: `0.9pt solid ${strong ? C.green : C.ink}`,
            backgroundColor: strong ? C.green : undefined,
            color: strong ? C.paper : C.ink,
          }}
        >
          <Text style={{ fontFamily: SANS, fontSize: 6.5, letterSpacing: 0.6 }}>
            {label}
          </Text>
          <Text
            hyphenationCallback={(word) => [word]}
            style={{
              fontFamily: strong ? BLACK : SANS,
              fontSize: strong
                ? 17
                : layoutName("", value, width - 6, { one: 13, two: 1, min: 6 }).size,
              lineHeight: 1.15,
              marginTop: strong ? 1 : 4,
            }}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Crest({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={CREST.viewBox}>
      <Path d={CREST.disc} fill={C.ink} />
      <Path d={CREST.beads} fill={C.orange} />
      <Path d={CREST.field} fill={C.paper} />
      <Path d={CREST.rim} fill="none" stroke={C.ink} strokeWidth={1} />
      <Monogram color={C.ink} />
      {CREST.flag.map((d, i) => (
        <Path key={d} d={d} fill={C.flag[i]} />
      ))}
      <Path d={CREST.bannerFolds} fill="#8d1420" />
      <Path d={CREST.banner} fill={C.red} />
      <Text
        x={100}
        y={173}
        fill="#ffffff"
        textAnchor="middle"
        style={{ fontFamily: BLACK, fontSize: 17.5 }}
      >
        {HONOUR_SCHOOL.banner}
      </Text>
    </Svg>
  );
}

const Monogram = ({ color }: { color: string }) => (
  <>
    <Path d={CREST.letterL} fill={color} />
    <Path d={CREST.letterM} fill={color} />
  </>
);

function Backdrop() {
  const { width, height } = PAGE;
  // A drawing as tall as the page would be pushed onto a second one.
  const drawn = height - 1;
  const mark = 390;
  return (
    <>
      <Svg
        viewBox={`0 0 ${width} ${drawn}`}
        style={{ position: "absolute", top: 0, left: 0, width, height: drawn }}
      >
        <Rect
          x={EDGE}
          y={EDGE}
          width={width - 2 * EDGE}
          height={height - 2 * EDGE}
          fill={C.ink}
        />
        <Path d={FRAME.motif} fill={C.orange} />
        <Path d={FRAME.beads} fill="none" stroke={C.bead} strokeWidth={0.8} />
        <Rect {...INNER} fill={C.paper} />
        <Rect
          x={INNER.x + 7}
          y={INNER.y + 7}
          width={INNER.width - 14}
          height={INNER.height - FOOTER - 14}
          fill="none"
          stroke={C.red}
          strokeWidth={0.8}
        />
      </Svg>
      <Svg
        viewBox="38 40 124 95"
        style={{
          position: "absolute",
          left: (width - mark) / 2,
          top: 190,
          width: mark,
          height: (mark * 95) / 124,
        }}
      >
        <Monogram color={C.watermark} />
      </Svg>
    </>
  );
}
