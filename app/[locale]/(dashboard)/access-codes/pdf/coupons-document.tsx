import { Document, Page, Path, Rect, Svg, Text, View } from "@react-pdf/renderer";
import { couponHash, showCode } from "@/lib/access-code-format";
import type { Coupon } from "@/lib/access-codes";
import { qrCode } from "@/lib/qr";
import { CARD_COLORS as C, fitSize } from "@/lib/school-card";
import { SITE_URL } from "@/lib/school";

/** Tenths of a millimetre to points. */
const u = (n: number) => (n * 72) / 254;

const BOLD = "Helvetica-Bold";
const COLUMNS = 2;
const PER_PAGE = 10;
const WIDTH = 950;
const HEIGHT = 554;
const MARGIN = 100;
const INSIDE = 40;
const QR = 300;

const ADDRESS = `${SITE_URL}/login/code`;
const SHOWN_ADDRESS = ADDRESS.replace("https://", "");

const TEXTS = {
  fr: {
    pupil: "CODE ÉLÈVE",
    parent: "CODE PARENT",
    class: "Classe",
    matricule: "Matricule",
    code: "Votre code",
    steps: [
      `Scannez le code QR ou ouvrez ${SHOWN_ADDRESS}`,
      "Vérifiez le matricule et le code.",
      "Choisissez votre mot de passe : votre compte est ouvert.",
    ],
    pupilNote: "Code personnel, valable une seule fois. Ne le montrez à personne.",
    parentNote: "À remettre au parent ou au tuteur. Valable une seule fois.",
  },
  en: {
    pupil: "STUDENT CODE",
    parent: "PARENT CODE",
    class: "Class",
    matricule: "Student ID",
    code: "Your code",
    steps: [
      `Scan the QR code or open ${SHOWN_ADDRESS}`,
      "Check the student ID and the code.",
      "Choose your password: your account is open.",
    ],
    pupilNote: "Personal code, works only once. Do not show it to anyone.",
    parentNote: "To be given to the parent or guardian. Works only once.",
  },
};

/** Names are never cut with a hyphen. */
const whole = (word: string) => [word];

/** Sheets of ten coupons, to cut along the grey lines. Each class starts on a
 *  new sheet, so that it can go straight to its main teacher. */
export function CouponsDocument({
  title,
  coupons,
}: {
  title: string;
  coupons: Coupon[];
}) {
  const pages: Coupon[][] = [];
  for (const coupon of coupons) {
    const page = pages.at(-1);
    if (page && page.length < PER_PAGE && page[0].className === coupon.className) {
      page.push(coupon);
    } else pages.push([coupon]);
  }
  return (
    <Document title={title}>
      {pages.map((page, i) => (
        <Page key={i} size="A4" style={{ fontFamily: "Helvetica", color: C.ink }}>
          {page.map((coupon, j) => (
            <View
              key={coupon.matricule}
              style={{
                position: "absolute",
                left: u(MARGIN + (j % COLUMNS) * WIDTH),
                top: u(MARGIN + Math.floor(j / COLUMNS) * HEIGHT),
                width: u(WIDTH),
                height: u(HEIGHT),
                padding: u(INSIDE),
                borderWidth: 0.4,
                borderColor: "#a1a1aa",
              }}
            >
              <CouponView coupon={coupon} />
            </View>
          ))}
        </Page>
      ))}
    </Document>
  );
}

function CouponView({ coupon }: { coupon: Coupon }) {
  const text = TEXTS[coupon.lang];
  const qr = qrCode(
    `${ADDRESS}#${couponHash(coupon.kind, coupon.matricule, coupon.code)}`
  );
  const name = `${coupon.lastName.toUpperCase()} ${coupon.firstName}`;
  const wide = WIDTH - 2 * INSIDE;
  const beside = wide - QR - 30;
  return (
    <>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: u(fitSize(coupon.school, 560, 24, 16)), color: C.label }}>
          {coupon.school} · {coupon.year}
        </Text>
        <Text style={{ fontFamily: BOLD, fontSize: u(26), color: C.from }}>
          {text[coupon.kind]}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: u(30), marginTop: u(14) }}>
        <View style={{ width: u(beside) }}>
          <Text
            hyphenationCallback={whole}
            style={{ fontFamily: BOLD, fontSize: u(fitSize(name, beside, 36, 24)), lineHeight: 1.15 }}
          >
            {name}
          </Text>
          <Text style={{ fontSize: u(25), marginTop: u(10) }}>
            {text.class} : {coupon.className}
          </Text>
          <Text style={{ fontSize: u(25), marginTop: u(6) }}>
            {text.matricule} :{" "}
            <Text style={{ fontFamily: BOLD }}>{coupon.matricule}</Text>
          </Text>
          <Text style={{ fontSize: u(20), marginTop: u(14), color: C.label }}>
            {text.code}
          </Text>
          <Text style={{ fontFamily: "Courier-Bold", fontSize: u(58), lineHeight: 1.1, color: C.from }}>
            {showCode(coupon.code)}
          </Text>
        </View>
        <Svg
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          style={{ width: u(QR), height: u(QR) }}
        >
          <Rect x={0} y={0} width={qr.size} height={qr.size} fill="#ffffff" />
          <Path d={qr.path} fill={C.ink} />
        </Svg>
      </View>
      <View style={{ position: "absolute", left: u(INSIDE), bottom: u(24), width: u(wide), gap: u(5) }}>
        {text.steps.map((step, i) => (
          <Text key={i} style={{ fontSize: u(21) }}>
            {i + 1}. {step}
          </Text>
        ))}
        <Text style={{ fontFamily: BOLD, fontSize: u(20), marginTop: u(4), color: C.from }}>
          {coupon.kind === "pupil" ? text.pupilNote : text.parentNote}
        </Text>
      </View>
    </>
  );
}
