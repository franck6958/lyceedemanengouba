import path from "node:path";
import {
  Document,
  Font,
  Image as Picture,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { SCHOOL } from "@/lib/school";
import type { Marks } from "@/lib/signatures";
import { SchoolEmblem } from "../../students/[id]/report-card/school-emblem";

const font = (file: string) => path.join(process.cwd(), "assets", "fonts", file);
// The built-in fonts have no √, ≤ or π. The regular file is named
// "Arimo-Lecture" inside: the bold one calls itself "Arimo-Regular", and two
// fonts of the same name get their letters mixed up in the file.
Font.register({
  family: "Arimo",
  fonts: [
    { src: font("Arimo-Regular.ttf") },
    { src: font("Arimo-Bold.ttf"), fontWeight: "bold" },
  ],
});
// Words are not cut: the report is read aloud and copied.
Font.registerHyphenationCallback((word) => [word]);

type Props = {
  labels: Record<
    | "title"
    | "class"
    | "year"
    | "period"
    | "date"
    | "lesson"
    | "content"
    | "homework"
    | "present"
    | "signature"
    | "visa"
    | "none"
    | "rates"
    | "head"
    | "printed",
    string
  >;
  className: string;
  year: string;
  period: string;
  rows: {
    id: string;
    date: string;
    time: string;
    subject: string;
    teacher: string;
    module: string | null;
    lesson: string | null;
    kind: string;
    content: string;
    steps: { label: string; text: string }[];
    homework: string;
    present: string;
    signed: string;
    marks: Marks;
    visaed: {
      by: string;
      at: string;
      remark: string | null;
      marks: Marks;
    } | null;
  }[];
  rates: { subject: string; text: string }[];
};

const LINE = "0.7pt solid #45425c";
const s = StyleSheet.create({
  page: {
    fontFamily: "Arimo",
    fontSize: 8,
    lineHeight: 1.3,
    paddingTop: 24,
    paddingBottom: 34,
    paddingHorizontal: 24,
    color: "#1e1b4b",
  },
  head: { flexDirection: "row", justifyContent: "space-between" },
  official: { width: 250, alignItems: "center", fontSize: 7.5 },
  title: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 1.2,
    marginBottom: 4,
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  facts: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
    marginTop: 3,
    marginBottom: 8,
    fontSize: 9,
  },
  bold: { fontWeight: "bold" },
  row: { flexDirection: "row", borderBottom: LINE, borderLeft: LINE },
  th: { backgroundColor: "#efeafb", fontWeight: "bold", borderTop: LINE },
  cell: { padding: 3, borderRight: LINE },
  foot: {
    position: "absolute",
    // Placed from the top, and first in the page: at the end and from the
    // bottom, it was not drawn.
    top: 572,
    left: 24,
    right: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
  },
});
const WIDTHS = ["9%", "20%", "29%", "14%", "6%", "10%", "12%"];

/** A signature and a stamp, under the name they belong to. */
const Signed = ({ marks }: { marks: Marks }) => (
  <View style={{ flexDirection: "row", gap: 2 }}>
    {[marks.signature, marks.seal].map(
      (data, i) =>
        data && (
          <Picture
            key={i}
            src={{ data, format: "png" }}
            style={{ width: i ? 28 : 44, height: 26, objectFit: "contain" }}
          />
        )
    )}
  </View>
);

export function RegisterDocument(p: Props) {
  const l = p.labels;
  const cells = (content: React.ReactNode[]) =>
    content.map((c, i) => (
      <View key={i} style={[s.cell, { width: WIDTHS[i] }]}>
        {c}
      </View>
    ));
  return (
    <Document title={`${l.title} ${p.className}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View fixed style={s.foot}>
          <Text>
            {l.title} · {p.className} · {l.printed}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${pageNumber} / ${totalPages}`
            }
          />
        </View>
        <View style={s.head}>
          <View style={s.official}>
            <Text style={s.bold}>REPUBLIQUE DU CAMEROUN</Text>
            <Text>Paix - Travail - Patrie</Text>
            <Text>MINISTERE DES ENSEIGNEMENTS SECONDAIRES</Text>
            <Text>DELEGATION REGIONALE DU {SCHOOL.region}</Text>
            <Text>DELEGATION DEPARTEMENTALE DU {SCHOOL.department}</Text>
            <Text style={s.bold}>{SCHOOL.nameFr}</Text>
          </View>
          <SchoolEmblem width={70} />
          <View style={s.official}>
            <Text style={s.bold}>REPUBLIC OF CAMEROON</Text>
            <Text>Peace - Work - Fatherland</Text>
            <Text>MINISTRY OF SECONDARY EDUCATION</Text>
            <Text>REGIONAL DELEGATION OF {SCHOOL.region}</Text>
            <Text>DIVISIONAL DELEGATION OF {SCHOOL.department}</Text>
            <Text style={s.bold}>{SCHOOL.nameEn}</Text>
          </View>
        </View>
        <Text style={s.title}>{l.title}</Text>
        <View style={s.facts}>
          {[
            [l.class, p.className],
            [l.year, p.year],
            [l.period, p.period],
          ].map(([label, value]) => (
            <Text key={label}>
              {label} : <Text style={s.bold}>{value}</Text>
            </Text>
          ))}
        </View>
        <View fixed style={[s.row, s.th]}>
          {cells(
            [
              l.date,
              l.lesson,
              l.content,
              l.homework,
              l.present,
              l.signature,
              l.visa,
            ].map((h) => <Text key={h}>{h}</Text>)
          )}
        </View>
        {p.rows.length === 0 && (
          <Text style={{ marginTop: 12, textAlign: "center" }}>{l.none}</Text>
        )}
        {p.rows.map((r) => (
          // A short session stays on one page; a long one may be cut.
          <View
            key={r.id}
            style={s.row}
            wrap={
              r.content.length + r.steps.reduce((n, x) => n + x.text.length, 0) >
              900
            }
          >
            {cells([
              <View key="d">
                <Text style={s.bold}>{r.date}</Text>
                <Text>{r.time}</Text>
              </View>,
              <View key="l">
                <Text style={s.bold}>{r.subject}</Text>
                {r.module && <Text>{r.module}</Text>}
                {r.lesson && <Text>{r.lesson}</Text>}
                <Text>{r.kind}</Text>
              </View>,
              <View key="c">
                <Text>{r.content}</Text>
                {r.steps.map((x) => (
                  <Text key={x.label} style={{ marginTop: 2 }}>
                    <Text style={s.bold}>{x.label} : </Text>
                    {x.text}
                  </Text>
                ))}
              </View>,
              <Text key="h">{r.homework}</Text>,
              <Text key="p">{r.present}</Text>,
              <View key="s">
                <Text style={s.bold}>{r.teacher}</Text>
                <Text>{r.signed}</Text>
                <Signed marks={r.marks} />
              </View>,
              r.visaed && (
                <View key="v">
                  <Text style={s.bold}>{r.visaed.by}</Text>
                  <Text>{r.visaed.at}</Text>
                  <Signed marks={r.visaed.marks} />
                  {r.visaed.remark && <Text>{r.visaed.remark}</Text>}
                </View>
              ),
            ])}
          </View>
        ))}
        <View wrap={false} style={{ marginTop: 10 }}>
          <Text style={s.bold}>{l.rates}</Text>
          {p.rates.map((r) => (
            <Text key={r.subject}>
              <Text style={s.bold}>{r.subject} : </Text>
              {r.text}
            </Text>
          ))}
          <Text style={[s.bold, { marginTop: 14, textAlign: "right" }]}>
            {l.head}
          </Text>
          <View style={{ height: 40 }} />
        </View>
      </Page>
    </Document>
  );
}
