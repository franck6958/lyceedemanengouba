import path from "node:path";
import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { SCHOOL } from "@/lib/school";
import { SchoolEmblem } from "../../../students/[id]/report-card/school-emblem";

const font = (file: string) => path.join(process.cwd(), "assets", "fonts", file);
Font.register({
  family: "Arimo",
  fonts: [
    { src: font("Arimo-Regular.ttf") },
    { src: font("Arimo-Bold.ttf"), fontWeight: "bold" },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const LINE = "0.7pt solid #45425c";
const s = StyleSheet.create({
  page: {
    fontFamily: "Arimo",
    fontSize: 8.5,
    lineHeight: 1.3,
    paddingTop: 24,
    paddingBottom: 34,
    paddingHorizontal: 24,
    color: "#1e1b4b",
  },
  head: { flexDirection: "row", justifyContent: "space-between" },
  official: { width: 250, alignItems: "center", fontSize: 7.5 },
  bold: { fontWeight: "bold" },
  title: {
    marginTop: 10,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 1.2,
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  subtitle: { textAlign: "center", fontSize: 11, marginTop: 4, marginBottom: 4 },
  h2: { fontSize: 11, fontWeight: "bold", marginTop: 12, marginBottom: 5 },
  row: { flexDirection: "row", borderBottom: LINE, borderLeft: LINE },
  th: { backgroundColor: "#efeafb", fontWeight: "bold", borderTop: LINE },
  cell: { padding: 3, borderRight: LINE },
  foot: {
    position: "absolute",
    // First in the page and placed from the top: see register-document.tsx.
    top: 572,
    left: 24,
    right: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
  },
  signatures: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
    height: 70,
  },
});

export type BookTable = {
  title?: string;
  /** Width in percent; `end` for amounts. */
  columns: { label: string; width: number; end?: boolean }[];
  rows: { cells: string[]; strong?: boolean }[];
};

/** Room for the tables, in points: under the heading, then on the next pages. */
const FIRST_PAGE = 440;
const NEXT_PAGE = 530;
const TITLE = 32;
const HEADER = 18;
const SIGNATURES = 90;
/** Letters per percent of width before a cell takes one more row of text. */
const LETTERS = 1.6;

/**
 * Tables are cut into pages beforehand: left to itself, the renderer lays out
 * everything that remains at each new page, and a year takes minutes. A line
 * that turns out higher than expected only makes its page run over.
 */
function toPages(tables: BookTable[]) {
  const pages: BookTable[][] = [[]];
  let left = FIRST_PAGE;
  const nextPage = () => {
    pages.push([]);
    left = NEXT_PAGE;
  };
  for (const table of tables) {
    const heights = table.rows.map(({ cells }) => {
      const lines = cells.map((text, i) =>
        Math.ceil(text.length / (table.columns[i].width * LETTERS))
      );
      return 7 + 11.1 * Math.max(1, ...lines);
    });
    const top = HEADER + (table.title ? TITLE : 0);
    const whole = heights.reduce((sum, h) => sum + h, top);
    // A table that fits on a page is not cut in two.
    if (whole > left && whole <= NEXT_PAGE) nextPage();
    let part: BookTable = { ...table, rows: [] };
    pages.at(-1)!.push(part);
    left -= top;
    table.rows.forEach((row, i) => {
      if (heights[i] > left) {
        nextPage();
        part = { ...table, title: undefined, rows: [] };
        pages.at(-1)!.push(part);
        left -= HEADER;
      }
      part.rows.push(row);
      left -= heights[i];
    });
  }
  if (left < SIGNATURES) nextPage();
  return pages;
}

/** The book or a report on paper: tables under the heading of the school. */
export function BookDocument(p: {
  title: string;
  subtitle: string;
  printed: string;
  tables: BookTable[];
  /** Who signs at the end. */
  signatures: string[];
}) {
  const pages = toPages(p.tables);
  return (
    <Document title={`${p.title} ${p.subtitle}`}>
      {pages.map((tables, page) => (
        <Page key={page} size="A4" orientation="landscape" style={s.page}>
          <View fixed style={s.foot}>
            <Text>{p.printed}</Text>
            <Text>{`${page + 1} / ${pages.length}`}</Text>
          </View>
          {page === 0 && (
            <>
              <View style={s.head}>
                <View style={s.official}>
                  <Text style={s.bold}>REPUBLIQUE DU CAMEROUN</Text>
                  <Text>Paix - Travail - Patrie</Text>
                  <Text>MINISTERE DES ENSEIGNEMENTS SECONDAIRES</Text>
                  <Text style={s.bold}>{SCHOOL.nameFr}</Text>
                </View>
                <SchoolEmblem width={56} />
                <View style={s.official}>
                  <Text style={s.bold}>REPUBLIC OF CAMEROON</Text>
                  <Text>Peace - Work - Fatherland</Text>
                  <Text>MINISTRY OF SECONDARY EDUCATION</Text>
                  <Text style={s.bold}>{SCHOOL.nameEn}</Text>
                </View>
              </View>
              <Text style={s.title}>{p.title}</Text>
              <Text style={s.subtitle}>{p.subtitle}</Text>
            </>
          )}
          {tables.map((table, n) => (
            <Table key={n} {...table} />
          ))}
          {page === pages.length - 1 && (
            <View style={s.signatures} wrap={false}>
              {p.signatures.map((who) => (
                <Text key={who} style={s.bold}>
                  {who}
                </Text>
              ))}
            </View>
          )}
        </Page>
      ))}
    </Document>
  );
}

function Table({ title, columns, rows }: BookTable) {
  const line = (cells: string[]) =>
    cells.map((text, i) => {
      const { width, end } = columns[i];
      return (
        <Text
          key={i}
          style={[s.cell, { width: `${width}%`, textAlign: end ? "right" : "left" }]}
        >
          {text}
        </Text>
      );
    });
  return (
    <View>
      {title && <Text style={s.h2}>{title}</Text>}
      <View style={[s.row, s.th]}>{line(columns.map((c) => c.label))}</View>
      {rows.map((row, i) => (
        <View key={i} style={row.strong ? [s.row, s.bold] : s.row} wrap={false}>
          {line(row.cells)}
        </View>
      ))}
    </View>
  );
}
