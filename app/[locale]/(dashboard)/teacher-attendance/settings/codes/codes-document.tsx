import path from "node:path";
import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { PdfQr } from "@/components/pdf-qr";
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

const s = StyleSheet.create({
  page: {
    fontFamily: "Arimo",
    padding: 48,
    alignItems: "center",
    color: "#111111",
  },
  school: { marginTop: 10, fontSize: 12, fontWeight: "bold", textAlign: "center" },
  title: { marginTop: 26, fontSize: 18, textAlign: "center" },
  room: {
    marginTop: 6,
    marginBottom: 22,
    lineHeight: 1.15,
    fontWeight: "bold",
    textAlign: "center",
  },
  how: { marginTop: 24, maxWidth: 400, fontSize: 15, lineHeight: 1.35, textAlign: "center" },
  note: { marginTop: 10, fontSize: 10, textAlign: "center" },
});

export function CodesDocument(p: {
  title: string;
  how: string;
  note: string;
  rooms: { id: string; name: string; url: string }[];
}) {
  return (
    <Document title={p.title}>
      {p.rooms.map((r) => (
        <Page key={r.id} size="A4" style={s.page}>
          <SchoolEmblem width={64} />
          <Text style={s.school}>{SCHOOL.nameFr}</Text>
          <Text style={s.title}>{p.title}</Text>
          <Text style={[s.room, { fontSize: r.name.length > 14 ? 28 : 46 }]}>
            {r.name}
          </Text>
          <View>
            <PdfQr url={r.url} caption="" size={330} />
          </View>
          <Text style={s.how}>{p.how}</Text>
          <Text style={s.note}>{p.note}</Text>
        </Page>
      ))}
    </Document>
  );
}
