import {
  type SyllabusRow,
  syllabusRowSchema,
} from "@/lib/validation/lesson-book";

/** Columns of the syllabus file, in the order of the template. */
export const COLUMNS = [
  ["module", "module"],
  ["titre_module", "moduleTitle"],
  ["famille_situations", "situationFamily"],
  ["numero_lecon", "number"],
  ["titre_lecon", "title"],
  ["tp", "isPractical"],
  ["heures", "plannedHours"],
  ["sequence", "sequenceRank"],
  ["date_prevue", "plannedOn"],
  ["contexte", "context"],
  ["action_attendue", "expectedAction"],
  ["ressources", "resources"],
] as const;
const REQUIRED = ["module", "titre_module", "numero_lecon", "titre_lecon"];

export const TEMPLATE = `\uFEFF${COLUMNS.map(([name]) => name).join(";")}\r\n`;

const plain = (s: string) =>
  s
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

/** Excel writes "15/09/2026"; both forms are read. */
const isoDate = (text: string) => {
  const m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : text;
};
const YES = ["oui", "o", "yes", "y", "x", "1", "tp", "vrai", "true"];
const NO = ["", "non", "n", "no", "0", "faux", "false"];

export type FileProblem = { line: number; column: string };
export type ParsedFile = {
  missing: string[];
  problems: FileProblem[];
  rows: SyllabusRow[];
};

/** Reads the lines of the file; nothing is guessed, what is wrong is listed. */
export function readSyllabus(lines: Record<string, string>[]): ParsedFile {
  const names = new Set(Object.keys(lines[0] ?? {}).map(plain));
  const missing = REQUIRED.filter((name) => !names.has(name));
  if (missing.length > 0) return { missing, problems: [], rows: [] };
  const problems: FileProblem[] = [];
  const rows: SyllabusRow[] = [];
  lines.forEach((raw, i) => {
    const cells = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [plain(k), String(v ?? "").trim()])
    );
    const cell = (name: string) => cells[name] ?? "";
    const tp = plain(cell("tp"));
    // The header is line 1.
    const line = i + 2;
    if (!YES.includes(tp) && !NO.includes(tp)) {
      problems.push({ line, column: "tp" });
      return;
    }
    const parsed = syllabusRowSchema.safeParse({
      ...Object.fromEntries(COLUMNS.map(([name, key]) => [key, cell(name)])),
      isPractical: YES.includes(tp),
      plannedOn: isoDate(cell("date_prevue")),
    });
    if (parsed.success) rows.push(parsed.data);
    else {
      const keys = new Set(parsed.error.issues.map((p) => p.path[0]));
      for (const [name, key] of COLUMNS) {
        if (keys.has(key)) problems.push({ line, column: name });
      }
    }
  });
  return { missing, problems, rows };
}

/** Excel in French saves in Windows-1252 unless told otherwise. */
export function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
