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
  subtitle: { textAlign: "center", fontSize: 11, marginTop: 4, marginBottom: 10 },
  h2: { fontSize: 11, fontWeight: "bold", marginTop: 16, marginBottom: 6 },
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
});

const DETAIL_WIDTHS = ["10%", "12%", "22%", "10%", "16%", "15%", "15%"];

export function ReportDocument(p: {
  title: string;
  month: string;
  printed: string;
  confidential: string;
  hint: string;
  empty: string;
  teacher: string;
  columns: string[];
  rows: { id: string; teacher: string; values: string[] }[];
  detailsTitle: string;
  detailColumns: string[];
  details: string[][];
}) {
  const width = `${78 / p.columns.length}%`;
  return (
    <Document title={`${p.title} ${p.month}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View fixed style={s.foot}>
          <Text>
            {p.confidential} {p.printed}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          />
        </View>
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
        <Text style={s.subtitle}>{p.month}</Text>
        {p.rows.length === 0 ? (
          <Text style={{ textAlign: "center" }}>{p.empty}</Text>
        ) : (
          <>
            <View style={[s.row, s.th]}>
              <Text style={[s.cell, { width: "22%" }]}>{p.teacher}</Text>
              {p.columns.map((c) => (
                <Text key={c} style={[s.cell, { width, textAlign: "right" }]}>
                  {c}
                </Text>
              ))}
            </View>
            {p.rows.map((r) => (
              <View key={r.id} style={s.row} wrap={false}>
                <Text style={[s.cell, s.bold, { width: "22%" }]}>{r.teacher}</Text>
                {r.values.map((v, i) => (
                  <Text key={i} style={[s.cell, { width, textAlign: "right" }]}>
                    {v}
                  </Text>
                ))}
              </View>
            ))}
            <Text style={{ marginTop: 5, fontSize: 7.5 }}>{p.hint}</Text>
          </>
        )}
        {p.details.length > 0 && (
          <>
            <Text style={s.h2} minPresenceAhead={60}>
              {p.detailsTitle}
            </Text>
            <View style={[s.row, s.th]}>
              {p.detailColumns.map((c, i) => (
                <Text key={c} style={[s.cell, { width: DETAIL_WIDTHS[i] }]}>
                  {c}
                </Text>
              ))}
            </View>
            {p.details.map((d, n) => (
              <View key={n} style={s.row} wrap={false}>
                {d.map((v, i) => (
                  <Text key={i} style={[s.cell, { width: DETAIL_WIDTHS[i] }]}>
                    {v}
                  </Text>
                ))}
              </View>
            ))}
          </>
        )}
      </Page>
    </Document>
  );
}
