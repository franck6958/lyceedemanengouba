import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { PdfQr } from "@/components/pdf-qr";
import type { Method } from "@/lib/finance/methods";
import { SCHOOL } from "@/lib/school";
import { CARD_COLORS as C, fitSize } from "@/lib/school-card";
import { SchoolEmblem } from "../../students/[id]/report-card/school-emblem";

const LABELS = {
  fr: {
    title: "REÇU DE PAIEMENT",
    number: "N°",
    receivedFor: "Reçu pour l'élève",
    matricule: "Matricule",
    class: "Classe",
    year: "Année scolaire",
    date: "Date du versement",
    method: "Mode de paiement",
    methods: {
      cash: "Espèces",
      mobile_money: "Mobile Money",
      bank: "Banque",
      cheque: "Chèque",
    },
    copy: "DUPLICATA",
    cancelled: "ANNULÉ",
    cancelledBy: "Versement annulé par l'écriture",
    reference: "Référence",
    amount: "Montant versé",
    francs: "francs CFA",
    remaining: "Reste à payer au",
    receivedBy: "Encaissé par",
    stamp: "Signature et cachet",
    scan: "Scannez pour vérifier ce reçu",
  },
  en: {
    title: "PAYMENT RECEIPT",
    number: "No.",
    receivedFor: "Received for the student",
    matricule: "Student ID",
    class: "Class",
    year: "School year",
    date: "Payment date",
    method: "Payment method",
    methods: {
      cash: "Cash",
      mobile_money: "Mobile Money",
      bank: "Bank",
      cheque: "Cheque",
    },
    copy: "DUPLICATE",
    cancelled: "CANCELLED",
    cancelledBy: "Payment cancelled by entry",
    reference: "Reference",
    amount: "Amount paid",
    francs: "CFA francs",
    remaining: "Left to pay on",
    receivedBy: "Received by",
    stamp: "Signature and stamp",
    scan: "Scan to check this receipt",
  },
} as const;

const RED = "#b91c1c";

const s = StyleSheet.create({
  page: { padding: 28, fontFamily: "Helvetica", fontSize: 10, color: C.ink },
  bold: { fontFamily: "Helvetica-Bold" },
  label: { fontSize: 8, color: C.label, marginBottom: 2 },
  mark: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderWidth: 1.2,
    borderColor: C.ink,
    borderRadius: 3,
  },
});

/** Half an A4 sheet: two receipts fit on one when printed. */
export function ReceiptDocument(p: {
  lang: "fr" | "en";
  number: string;
  date: string;
  studentName: string;
  matricule: string;
  className: string;
  year: string;
  amount: string;
  words: string;
  method: Method;
  /** Printed before: this one is not the original. */
  copy: boolean;
  /** Number of the entry that cancels the payment. */
  cancelledBy: string | null;
  reference: string | null;
  receivedBy: string | null;
  remaining: string;
  today: string;
  checkUrl: string;
}) {
  const t = LABELS[p.lang];
  const cells: [string, string][] = [
    [t.matricule, p.matricule],
    [t.class, p.className],
    [t.year, p.year],
    [t.date, p.date],
    [t.method, t.methods[p.method]],
  ];
  if (p.reference) cells.push([t.reference, p.reference]);
  else if (p.receivedBy) cells.push([t.receivedBy, p.receivedBy]);

  return (
    <Document title={`${t.title} ${p.number}`}>
      <Page size="A5" orientation="landscape" style={s.page}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            paddingBottom: 12,
            borderBottomWidth: 2,
            borderColor: C.via,
          }}
        >
          <SchoolEmblem width={70} />
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { fontSize: 13 }]}>
              {p.lang === "en" ? SCHOOL.nameEn : SCHOOL.nameFr}
            </Text>
            <Text style={{ fontSize: 8, marginTop: 3 }}>
              {p.lang === "en" ? SCHOOL.contactEn : SCHOOL.contactFr}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[s.bold, { fontSize: 16, color: C.from }]}>
              {t.title}
            </Text>
            <Text style={{ fontSize: 11, marginTop: 4 }}>
              {t.number} <Text style={s.bold}>{p.number}</Text>
            </Text>
            {(p.copy || p.cancelledBy) && (
              <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
                {p.copy && <Text style={s.mark}>{t.copy}</Text>}
                {p.cancelledBy && (
                  <Text style={[s.mark, { color: RED, borderColor: RED }]}>
                    {t.cancelled}
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>

        <View style={{ marginTop: 14 }}>
          <Text style={s.label}>{t.receivedFor}</Text>
          <Text
            style={[s.bold, { fontSize: fitSize(p.studentName, 530, 17, 11) }]}
          >
            {p.studentName}
          </Text>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 12 }}>
          {cells.map(([label, value]) => (
            <View
              key={label}
              style={{ width: "33.33%", paddingRight: 10, marginBottom: 10 }}
            >
              <Text style={s.label}>{label}</Text>
              <Text style={[s.bold, { fontSize: fitSize(value, 165, 11, 7) }]}>
                {value}
              </Text>
            </View>
          ))}
        </View>

        <View
          style={{
            marginTop: 2,
            padding: 12,
            borderRadius: 8,
            backgroundColor: C.tint,
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
          }}
        >
          <View>
            <Text style={s.label}>{t.amount}</Text>
            <Text style={[s.bold, { fontSize: 20, color: C.from }]}>
              {p.amount}
            </Text>
          </View>
          <Text style={{ flex: 1, textAlign: "right", lineHeight: 1.3 }}>
            {p.words} {t.francs}
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginTop: 14,
          }}
        >
          <PdfQr url={p.checkUrl} caption={t.scan} size={76} />
          <View style={{ width: 200, marginTop: 4 }}>
            <Text style={s.label}>
              {t.remaining} {p.today}
            </Text>
            <Text style={[s.bold, { fontSize: 12 }]}>{p.remaining}</Text>
            {p.cancelledBy && (
              <View style={{ marginTop: 8 }}>
                <Text style={[s.label, { color: RED }]}>{t.cancelledBy}</Text>
                <Text style={[s.bold, { color: RED }]}>{p.cancelledBy}</Text>
              </View>
            )}
            {p.reference && p.receivedBy && (
              <View style={{ marginTop: 10 }}>
                <Text style={s.label}>{t.receivedBy}</Text>
                <Text style={s.bold}>{p.receivedBy}</Text>
              </View>
            )}
          </View>
          <View
            style={{
              width: 170,
              height: 82,
              padding: 6,
              borderWidth: 0.8,
              borderColor: C.via,
              borderRadius: 6,
            }}
          >
            <Text style={s.label}>{t.stamp}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
