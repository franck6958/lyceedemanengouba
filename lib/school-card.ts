// What a school card shows and how it is laid out, shared by the card on
// screen and the one in the PDF. No "server-only": the browser uses it too.

/** What the school can still fill in; the name and the class always exist. */
export type CardField = "photo" | "gender" | "dob" | "pob" | "father" | "mother";

export type SchoolCard = {
  studentId: string;
  lang: "fr" | "en";
  school: string;
  year: string;
  matricule: string;
  lastName: string;
  firstName: string;
  gender: "M" | "F" | null;
  /** DD/MM/YYYY */
  dob: string | null;
  pob: string | null;
  father: string | null;
  mother: string | null;
  className: string;
  /** Null for classes without one (6ème to 3ème, Form 1 to Form 5). */
  series: string | null;
  /** In the QR code: the school's page that confirms the card. */
  checkUrl: string;
  photoUrl: string | null;
  /** Shown with a photo that is not theirs (see TEST_PHOTOS). */
  testPhoto: boolean;
  missing: CardField[];
};

/** Levels whose classes are split into series. */
const SERIES_LEVEL =
  /^(2n?de|seconde|1\s?[eè]re|premi[eè]re|t(le|erminale)|lower sixth|upper sixth)\b\.?/i;

/** "1ère C" → "C", "Tle TI" → "TI", "Lower Sixth Arts" → "Arts", "3ème B" → null. */
export function classSeries(className: string): string | null {
  // \b does not see "è" as a letter, but the levels all end with a plain one.
  const level = className.trim().match(SERIES_LEVEL);
  if (!level) return null;
  const rest = className.trim().slice(level[0].length);
  // "1ère C2" and "1ère C 2" are the second class of series C.
  return rest.replace(/[\s-]*\d+$/, "").replace(/^[\s-]+/, "").trim() || null;
}

/** The series found among these classes, in alphabetical order. */
export const getSeries = (classes: { name: string }[]) =>
  [...new Set(classes.flatMap((c) => classSeries(c.name) ?? []))].sort();

const LABELS = {
  fr: {
    title: "CARTE SCOLAIRE",
    motto: "Discipline – Travail – Succès",
    year: "Année scolaire",
    name: "Nom et prénoms",
    gender: "Sexe",
    M: "Masculin",
    F: "Féminin",
    born: { M: "Né le", F: "Née le", none: "Né(e) le" },
    at: "à",
    father: "Nom du père",
    mother: "Nom de la mère",
    class: "Classe",
    series: "Série",
    matricule: "Matricule",
    qr: "QR code de vérification",
  },
  en: {
    title: "SCHOOL ID CARD",
    motto: "Discipline – Work – Success",
    year: "School year",
    name: "Full name",
    gender: "Sex",
    M: "Male",
    F: "Female",
    born: { M: "Born on", F: "Born on", none: "Born on" },
    at: "in",
    father: "Father's name",
    mother: "Mother's name",
    class: "Class",
    series: "Series",
    matricule: "Student ID",
    qr: "Verification QR code",
  },
} as const;

/** In place of something the school has not filled in. */
export const BLANK = "—";

export type CardRow = { label: string; value: string; width: number }[];

/** The texts of a card, in the language of its section. With the principal's
 *  signature or other stamps, the birth leaves them their place. */
export function cardTexts(card: SchoolCard, stamped = false) {
  const t = LABELS[card.lang];
  const born = [card.dob, card.pob && `${t.at} ${card.pob}`]
    .filter(Boolean)
    .join(" ");
  /** The lower rows leave room for the QR code. */
  const beside = CARD.info - CARD.gap - CARD.qr.size;
  const series = card.series ? 112 : 0;
  const rows: CardRow[] = [
    [
      {
        label: t.gender,
        value: card.gender ? t[card.gender] : BLANK,
        width: 130,
      },
      {
        label: t.born[card.gender ?? "none"],
        value: born || BLANK,
        width: (stamped ? beside : CARD.info) - CARD.gap - 130,
      },
    ],
    [{ label: t.father, value: card.father ?? BLANK, width: beside }],
    [{ label: t.mother, value: card.mother ?? BLANK, width: beside }],
    [
      {
        label: t.class,
        value: card.className,
        width: series ? beside - CARD.gap - series : beside,
      },
      ...(card.series
        ? [{ label: t.series, value: card.series, width: series }]
        : []),
    ],
  ];
  return {
    title: t.title,
    motto: t.motto,
    year: `${t.year} ${card.year}`,
    name: t.name,
    matricule: t.matricule,
    qr: t.qr,
    rows,
  };
}

/** In tenths of a millimetre: a card is 85.6 × 54 mm, like an identity card. */
export const CARD = {
  width: 856,
  height: 540,
  header: 124,
  flag: 8,
  footer: 34,
  margin: 32,
  photo: { width: 222, height: 296, top: 150 },
  /** Left edge and width of the information beside the photo. */
  left: 284,
  info: 540,
  gap: 20,
  /** Under the date of birth, against the right edge of the information. */
  qr: { size: 164, top: 334 },
  /** The principal's signature and other stamps, between the date of birth and the QR code. */
  stamps: { left: 648, top: 254, width: 176, height: 76 },
} as const;

export const CARD_COLORS = {
  from: "#4a2499",
  via: "#6d3fd1",
  to: "#0e7c93",
  ink: "#1f1637",
  label: "#6d3fd1",
  paper: "#fbfaff",
  tint: "#ece4fd",
  flag: ["#007a5e", "#ce1126", "#fcd116"],
} as const;

/** Rough width of a bold text, in em: enough to shrink one that is too long. */
function emWidth(text: string) {
  let width = 0;
  for (const c of text) {
    if (/[MW]/.test(c)) width += 0.9;
    else if (/[mw]/.test(c)) width += 0.88;
    else if (/[\s.,'’/ijlIft-]/.test(c)) width += 0.36;
    else if (/\p{Lu}/u.test(c)) width += 0.74;
    else width += 0.61;
  }
  return width;
}

/** The size at which a text fits on one line, never under `min`: it then wraps. */
export function fitSize(text: string, width: number, size: number, min: number) {
  return Math.max(min, Math.min(size, width / emWidth(text)));
}
