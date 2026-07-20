import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { MentionCode, SubjectAverage } from "@/lib/grades";

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 10, fontFamily: "Helvetica" },
  header: { marginBottom: 16, textAlign: "center" },
  bulletinHeader: { fontSize: 9, color: "#333333", marginBottom: 6 },
  bulletinFooter: {
    marginTop: 20,
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: "#cccccc",
    fontSize: 9,
    color: "#555555",
    textAlign: "center",
  },
  title: { fontSize: 14, fontWeight: 700, marginBottom: 4 },
  subtitle: { fontSize: 10, color: "#555555" },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  table: { display: "flex", width: "100%", borderWidth: 1, borderColor: "#cccccc" },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#cccccc" },
  tableHeaderCell: {
    flex: 1,
    padding: 4,
    fontWeight: 700,
    backgroundColor: "#f0f0f0",
  },
  tableCell: { flex: 1, padding: 4 },
  summary: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  block: { marginTop: 12 },
  blockLabel: { fontWeight: 700 },
});

type Lang = "fr" | "en";

const LABELS: Record<Lang, Record<string, string>> = {
  fr: {
    reportCard: "Bulletin de notes",
    term: "Période",
    year: "Année",
    student: "Élève",
    matricule: "Matricule",
    class: "Classe",
    subject: "Matière",
    coefficient: "Coefficient",
    average: "Moyenne",
    termAverage: "Moyenne générale",
    rank: "Rang",
    mention: "Mention",
    annualAverage: "Moyenne annuelle",
    annualRank: "Rang annuel",
    attendance: "Assiduité",
    absences: "Absences",
    justified: "justifiées",
    unjustified: "non justifiées",
    councilRemark: "Appréciation du conseil de classe",
    decision: "Décision",
  },
  en: {
    reportCard: "Report Card",
    term: "Term",
    year: "Year",
    student: "Student",
    matricule: "Student ID",
    class: "Class",
    subject: "Subject",
    coefficient: "Coefficient",
    average: "Average",
    termAverage: "Term Average",
    rank: "Rank",
    mention: "Grade",
    annualAverage: "Annual Average",
    annualRank: "Annual Rank",
    attendance: "Attendance",
    absences: "Absences",
    justified: "justified",
    unjustified: "unjustified",
    councilRemark: "Class council remark",
    decision: "Decision",
  },
};

const MENTIONS: Record<Lang, Record<MentionCode, string>> = {
  fr: {
    excellent: "Excellent",
    very_good: "Très Bien",
    good: "Bien",
    fairly_good: "Assez Bien",
    pass: "Passable",
    fail: "Insuffisant",
  },
  en: {
    excellent: "Excellent",
    very_good: "Very Good",
    good: "Good",
    fairly_good: "Fairly Good",
    pass: "Pass",
    fail: "Fail",
  },
};

export type ReportCardDocumentProps = {
  lang: Lang;
  establishmentName: string;
  studentName: string;
  matricule: string;
  className: string;
  termName: string;
  schoolYearLabel: string;
  subjects: SubjectAverage[];
  average: number | null;
  mention: MentionCode | null;
  rank: number | null;
  classSize: number;
  annualAverage: number | null;
  annualRank: number | null;
  annualClassSize: number;
  absencesTotal: number;
  absencesJustified: number;
  remark: string | null;
  decision: string | null;
  bulletinHeader: string | null;
  bulletinFooter: string | null;
};

export function ReportCardDocument({
  lang,
  establishmentName,
  studentName,
  matricule,
  className,
  termName,
  schoolYearLabel,
  subjects,
  average,
  mention,
  rank,
  classSize,
  annualAverage,
  annualRank,
  annualClassSize,
  absencesTotal,
  absencesJustified,
  remark,
  decision,
  bulletinHeader,
  bulletinFooter,
}: ReportCardDocumentProps) {
  const t = LABELS[lang];
  const fmt = (n: number | null) => (n !== null ? n.toFixed(2) : "-");
  const subjectName = (s: SubjectAverage) => (lang === "en" ? s.nameEn : s.nameFr);
  const absencesUnjustified = absencesTotal - absencesJustified;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {bulletinHeader ? (
            <Text style={styles.bulletinHeader}>{bulletinHeader}</Text>
          ) : null}
          <Text style={styles.title}>{establishmentName}</Text>
          <Text style={styles.subtitle}>
            {t.reportCard} — {termName} — {t.year} {schoolYearLabel}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text>
            {t.student} : {studentName}
          </Text>
          <Text>
            {t.matricule} : {matricule}
          </Text>
          <Text>
            {t.class} : {className}
          </Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={styles.tableHeaderCell}>{t.subject}</Text>
            <Text style={styles.tableHeaderCell}>{t.coefficient}</Text>
            <Text style={styles.tableHeaderCell}>{t.average}</Text>
          </View>
          {subjects.map((s) => (
            <View style={styles.tableRow} key={s.subjectId}>
              <Text style={styles.tableCell}>{subjectName(s)}</Text>
              <Text style={styles.tableCell}>{s.coefficient}</Text>
              <Text style={styles.tableCell}>{fmt(s.average)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.summary}>
          <Text>
            {t.termAverage} : {fmt(average)} / 20
          </Text>
          <Text>
            {t.rank} : {rank !== null ? `${rank} / ${classSize}` : "-"}
          </Text>
          <Text>
            {t.mention} : {mention ? MENTIONS[lang][mention] : "-"}
          </Text>
        </View>

        <View style={styles.summary}>
          <Text>
            {t.annualAverage} : {fmt(annualAverage)} / 20
          </Text>
          <Text>
            {t.annualRank} :{" "}
            {annualRank !== null ? `${annualRank} / ${annualClassSize}` : "-"}
          </Text>
        </View>

        <View style={styles.block}>
          <Text>
            <Text style={styles.blockLabel}>{t.attendance} : </Text>
            {absencesTotal} {t.absences} ({absencesJustified} {t.justified},{" "}
            {absencesUnjustified} {t.unjustified})
          </Text>
        </View>

        {(remark || decision) && (
          <View style={styles.block}>
            {remark && (
              <Text>
                <Text style={styles.blockLabel}>{t.councilRemark} : </Text>
                {remark}
              </Text>
            )}
            {decision && (
              <Text>
                <Text style={styles.blockLabel}>{t.decision} : </Text>
                {decision}
              </Text>
            )}
          </View>
        )}

        {bulletinFooter ? (
          <Text style={styles.bulletinFooter}>{bulletinFooter}</Text>
        ) : null}
      </Page>
    </Document>
  );
}
