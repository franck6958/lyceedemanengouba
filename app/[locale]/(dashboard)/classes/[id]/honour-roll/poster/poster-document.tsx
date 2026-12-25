import {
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
import type { Distinction } from "@/lib/honour-roll";
import { CARD_COLORS as C, fitSize } from "@/lib/school-card";
import { SchoolEmblem } from "../../../../students/[id]/report-card/school-emblem";

const BOLD = "Helvetica-Bold";
const GOLD = "#c98a12";
/** A4, in points: it can be enlarged to A3 by the printer. */
const PAGE = { width: 595.28, height: 841.5 };
const HEADER = 190;

const TEXTS = {
  fr: {
    title: "TABLEAU D'HONNEUR",
    line: "Le lycée félicite ces élèves pour leur travail.",
    congratulations: "Félicitations",
    encouragements: "Encouragements",
    honourRoll: "Tableau d'honneur",
    signer: "Le Proviseur",
  },
  en: {
    title: "ROLL OF HONOUR",
    line: "The school congratulates these students on their work.",
    congratulations: "Congratulations",
    encouragements: "Encouragements",
    honourRoll: "Honour roll",
    signer: "The Principal",
  },
} as const;

export type PosterStudent = {
  id: string;
  lastName: string;
  firstName: string;
  distinction: Distinction;
  photo: Buffer | null;
};

/** Few students get large portraits; many still fit, twelve per page. */
function layout(count: number) {
  if (count <= 2) return { columns: count, rows: 1, photo: 190 };
  if (count <= 4) return { columns: 2, rows: 2, photo: 170 };
  if (count <= 6) return { columns: 2, rows: 3, photo: 112 };
  if (count <= 9) return { columns: 3, rows: 3, photo: 112 };
  return { columns: 3, rows: 4, photo: 72 };
}

export function PosterDocument({
  lang,
  school,
  className,
  termName,
  year,
  students,
}: {
  lang: "fr" | "en";
  school: string;
  className: string;
  termName: string;
  year: string;
  students: PosterStudent[];
}) {
  const text = TEXTS[lang];
  const { columns, rows, photo } = layout(students.length);
  const perPage = columns * rows;
  const pages = Array.from(
    { length: Math.ceil(students.length / perPage) },
    (_, i) => students.slice(i * perPage, (i + 1) * perPage)
  );
  const cell = { width: (PAGE.width - 72) / columns, height: 545 / rows };

  return (
    <Document title={`${text.title} - ${className}`}>
      {pages.map((page, i) => (
        <Page key={i} size="A4" style={{ fontFamily: "Helvetica", color: C.ink }}>
          <Backdrop />
          <View
            style={{
              height: HEADER,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 36,
              gap: 20,
              color: "#ffffff",
            }}
          >
            <View
              style={{
                width: 112,
                height: 96,
                borderRadius: 14,
                backgroundColor: "#ffffff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SchoolEmblem width={100} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, marginBottom: 6 }}>
                {school.toUpperCase()}
              </Text>
              <Text style={{ fontFamily: BOLD, fontSize: 30, lineHeight: 1.1 }}>
                {text.title}
              </Text>
              <Text style={{ fontFamily: BOLD, fontSize: 15, marginTop: 8 }}>
                {`${className}  ·  ${termName}  ·  ${year}`}
              </Text>
            </View>
          </View>

          <Text
            style={{ textAlign: "center", fontSize: 12, color: C.label, marginTop: 26 }}
          >
            {text.line}
          </Text>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              paddingHorizontal: 36,
              marginTop: 6,
            }}
          >
            {page.map((s) => (
              <View
                key={s.id}
                wrap={false}
                style={{
                  width: cell.width,
                  height: cell.height,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Portrait student={s} size={photo} />
                <Text
                  hyphenationCallback={(word) => [word]}
                  style={{
                    fontFamily: BOLD,
                    fontSize: fitSize(s.lastName.toUpperCase(), cell.width - 12, photo > 150 ? 18 : 13, 8),
                    marginTop: 8,
                    textAlign: "center",
                    lineHeight: 1.15,
                  }}
                >
                  {s.lastName.toUpperCase()}
                </Text>
                <Text
                  hyphenationCallback={(word) => [word]}
                  style={{
                    fontSize: fitSize(s.firstName, cell.width - 12, photo > 150 ? 15 : 11, 8),
                    textAlign: "center",
                    lineHeight: 1.2,
                  }}
                >
                  {s.firstName}
                </Text>
                <Text
                  style={{
                    marginTop: 3,
                    paddingTop: 4,
                    paddingBottom: 2,
                    paddingHorizontal: 9,
                    borderRadius: 9,
                    fontFamily: BOLD,
                    fontSize: 9,
                    color: s.distinction === "honourRoll" ? C.via : "#7a4f00",
                    backgroundColor:
                      s.distinction === "honourRoll" ? C.tint : "#fdeecb",
                  }}
                >
                  {text[s.distinction]}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={{
              position: "absolute",
              right: 48,
              bottom: 32,
              fontFamily: BOLD,
              fontSize: 10,
            }}
          >
            {text.signer}
          </Text>
          {pages.length > 1 && (
            <Text
              style={{ position: "absolute", left: 48, bottom: 32, fontSize: 9, color: C.label }}
            >
              {`${i + 1} / ${pages.length}`}
            </Text>
          )}
        </Page>
      ))}
    </Document>
  );
}

function Portrait({ student, size }: { student: PosterStudent; size: number }) {
  const frame = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: 3,
    borderColor: student.distinction === "honourRoll" ? C.via : GOLD,
    backgroundColor: C.tint,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  return (
    <View style={frame}>
      {student.photo ? (
        <Picture
          src={{ data: student.photo, format: "jpg" }}
          style={{
            width: size - 10,
            height: size - 10,
            borderRadius: size / 2,
            objectFit: "cover",
            objectPosition: "50% 15%",
          }}
        />
      ) : (
        <Text style={{ fontFamily: BOLD, fontSize: size / 3, color: C.via }}>
          {`${student.firstName.charAt(0)}${student.lastName.charAt(0)}`.toUpperCase()}
        </Text>
      )}
    </View>
  );
}

function Backdrop() {
  const { width: w, height: h } = PAGE;
  return (
    <Svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ position: "absolute", top: 0, left: 0, width: w, height: h }}
    >
      <Defs>
        <LinearGradient id="top" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={C.from} />
          <Stop offset="0.55" stopColor={C.via} />
          <Stop offset="1" stopColor={C.to} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={C.paper} />
      <Path
        d={`M0 0 H${w} V${HEADER - 22} Q${w / 2} ${HEADER + 18} 0 ${HEADER - 22} Z`}
        fill="url(#top)"
      />
      <Path
        d={`M0 ${HEADER - 22} Q${w / 2} ${HEADER + 18} ${w} ${HEADER - 22}`}
        fill="none"
        stroke={GOLD}
        strokeWidth={4}
      />
      <Rect
        x={20}
        y={HEADER + 14}
        width={w - 40}
        height={h - HEADER - 34}
        rx={16}
        fill="none"
        stroke={GOLD}
        strokeWidth={1}
      />
      {C.flag.map((color, i) => (
        <Rect
          key={color}
          x={(w / 3) * i}
          y={h - 8}
          width={w / 3}
          height={8}
          fill={color}
        />
      ))}
    </Svg>
  );
}
