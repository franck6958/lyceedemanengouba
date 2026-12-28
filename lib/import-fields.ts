// Shared (client + server) mapping between spreadsheet headers and our fields.
// No "server-only" here — the import wizard uses it in the browser too.

export type ImportEntity = "students" | "staff";

/** Canonical field order used for the downloadable template. */
export const TEMPLATE_HEADERS: Record<ImportEntity, string[]> = {
  students: [
    "matricule",
    "nom",
    "prenom",
    "sexe",
    "date de naissance",
    "lieu de naissance",
    "adresse",
    "nom du pere",
    "nom de la mere",
    "classe",
    "tuteur",
    "telephone tuteur",
    "lien",
  ],
  staff: ["nom", "prenom", "fonction", "telephone", "email", "matiere", "classes"],
};

export const TEMPLATE_EXAMPLE: Record<ImportEntity, string[]> = {
  students: [
    "LBN-2026-001",
    "NKOLO",
    "Jean",
    "M",
    "2010-05-14",
    "Nkongsamba",
    "Nkongsamba centre",
    "NKOLO Paul",
    "EBOA Marie",
    "3e A",
    "NKOLO Paul",
    "699000000",
    "Père",
  ],
  staff: [
    "MBALLA",
    "Alice",
    "Enseignant",
    "699111222",
    "a.mballa@example.com",
    "Mathématiques",
    "3ème, 4ème",
  ],
};

function norm(header: string): string {
  return header
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** A person's name whatever the order, the case and the accents. */
export const nameKey = (...names: string[]) =>
  [...new Set(norm(names.join(" ")).split(/[^\p{L}\p{N}]+/u))]
    .filter(Boolean)
    .sort()
    .join(" ");

/** Last nine digits, so that +237 6… and 6… are the same number. */
export const phoneKey = (phone?: string | null) => {
  const digits = (phone ?? "").replace(/\D/g, "").slice(-9);
  return digits.length === 9 ? digits : "";
};

const CLASS_WORDS: [RegExp, string][] = [
  [/^sixieme\b/, "6"],
  [/^cinquieme\b/, "5"],
  [/^quatrieme\b/, "4"],
  [/^troisieme\b/, "3"],
  [/^seconde\b/, "2"],
  [/^premiere\b/, "1"],
  [/^([1-6])\s*(ieme|eme|ere|re|nde|nd|de|e)\b/, "$1"],
  [/^(terminale|term|tle|t)\b/, "tle"],
  [/\ballemand\b/, "all"],
  [/\bespagnol\b/, "esp"],
  [/\bchinois\b/, "chi"],
  [/\barabe\b/, "arb"],
];

/** "1ere a espagnol", "1ère A Esp" and "1e A-Esp" are the same class. */
export const classKey = (name: string) =>
  CLASS_WORDS.reduce((s, [word, short]) => s.replace(word, short), norm(name))
    .replace(/[^a-z0-9]/g, "");

/** "3ème, 4ème" or "3ème / 4ème": the classes of one cell. */
export const splitClasses = (cell?: string | null) =>
  (cell ?? "")
    .split(/[,;/+|\n]/)
    .map((name) => name.trim())
    .filter(Boolean);

// The codes of the subjects are left out on purpose: CHI is chemistry, while
// "Chi" in the name of a class is Chinese.
const SUBJECT_WORDS: Record<string, string> = {
  math: "mathematiques",
  maths: "mathematiques",
  philo: "philosophie",
  info: "informatique",
  eps: "educationphysiqueetsportive",
  ecm: "educationalacitoyennete",
  english: "englishlanguage",
  literature: "literatureinenglish",
  citizenship: "citizenshipeducation",
};

/** A subject's name whatever the case and the accents; "maths" too. */
export const subjectKey = (name: string) => {
  const key = norm(name).replace(/[^\p{L}\p{N}]/gu, "");
  return SUBJECT_WORDS[key] ?? key;
};

/** What separates the columns, read from the headers alone: further down, a
 *  cell may hold several classes with commas between them. */
export const delimiterOf = (text: string) => {
  const headers = text.trimStart().split(/\r?\n/, 1)[0];
  const count = (sign: string) => headers.split(sign).length;
  return [";", "\t", ","].reduce((best, sign) => (count(sign) > count(best) ? sign : best));
};

const ALIASES: Record<ImportEntity, Record<string, string>> = {
  students: {
    matricule: "matricule",
    "student id": "matricule",
    id: "matricule",
    nom: "lastName",
    "last name": "lastName",
    lastname: "lastName",
    surname: "lastName",
    prenom: "firstName",
    prenoms: "firstName",
    "first name": "firstName",
    firstname: "firstName",
    sexe: "gender",
    genre: "gender",
    gender: "gender",
    "date de naissance": "dob",
    "date of birth": "dob",
    dob: "dob",
    naissance: "dob",
    birthdate: "dob",
    "lieu de naissance": "pob",
    "place of birth": "pob",
    pob: "pob",
    adresse: "address",
    address: "address",
    pere: "fatherName",
    "nom du pere": "fatherName",
    father: "fatherName",
    "father's name": "fatherName",
    mere: "motherName",
    "nom de la mere": "motherName",
    mother: "motherName",
    "mother's name": "motherName",
    classe: "className",
    class: "className",
    "class name": "className",
    tuteur: "guardianName",
    "nom du tuteur": "guardianName",
    parent: "guardianName",
    guardian: "guardianName",
    "guardian name": "guardianName",
    "telephone tuteur": "guardianPhone",
    "guardian phone": "guardianPhone",
    telephone: "guardianPhone",
    phone: "guardianPhone",
    tel: "guardianPhone",
    lien: "guardianRelationship",
    "lien de parente": "guardianRelationship",
    relationship: "guardianRelationship",
    relation: "guardianRelationship",
  },
  staff: {
    nom: "lastName",
    "last name": "lastName",
    lastname: "lastName",
    surname: "lastName",
    prenom: "firstName",
    prenoms: "firstName",
    "first name": "firstName",
    firstname: "firstName",
    fonction: "position",
    poste: "position",
    position: "position",
    role: "position",
    telephone: "phone",
    phone: "phone",
    tel: "phone",
    mobile: "phone",
    email: "email",
    "e-mail": "email",
    mail: "email",
    courriel: "email",
    matiere: "subjectName",
    matieres: "subjectName",
    discipline: "subjectName",
    subject: "subjectName",
    subjects: "subjectName",
    classe: "classNames",
    classes: "classNames",
    class: "classNames",
  },
};

/** Maps each header column index to a known field (unrecognised columns are dropped). */
export function mapHeaders(
  headers: string[],
  entity: ImportEntity
): Record<number, string> {
  const aliases = ALIASES[entity];
  const map: Record<number, string> = {};
  headers.forEach((h, i) => {
    const field = aliases[norm(h)];
    if (field && !Object.values(map).includes(field)) map[i] = field;
  });
  return map;
}

/** What is not understood is kept, for the check to refuse it. */
export function normalizeGender(value: string): string {
  const n = norm(value);
  if (["m", "masculin", "male", "garcon", "boy", "homme", "h"].includes(n))
    return "M";
  if (["f", "feminin", "female", "fille", "girl", "femme"].includes(n))
    return "F";
  return value;
}

/** Same here: a date is never dropped without a word. */
export function normalizeDate(value: string): string {
  const s = value.trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return s;
}

/** Builds a `{ field: value }` record from a raw row using the header map. */
export function buildRow(
  headerMap: Record<number, string>,
  cells: string[]
): Record<string, string> {
  const row: Record<string, string> = {};
  for (const [idx, field] of Object.entries(headerMap)) {
    let value = (cells[Number(idx)] ?? "").toString().trim();
    if (field === "gender") value = normalizeGender(value);
    else if (field === "dob") value = normalizeDate(value);
    row[field] = value;
  }
  return row;
}
