import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 10, fontFamily: "Helvetica" },
  header: { marginBottom: 16, textAlign: "center" },
  title: { fontSize: 14, fontWeight: 700, marginBottom: 4 },
  subtitle: { fontSize: 10, color: "#555555" },
  table: { borderWidth: 1, borderColor: "#cccccc" },
  row: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#cccccc" },
  hCell: { padding: 4, fontWeight: 700, backgroundColor: "#f0f0f0" },
  cell: { padding: 4 },
  cNum: { width: "8%" },
  cMat: { width: "24%" },
  cName: { width: "30%" },
  cFirst: { width: "28%" },
  cSex: { width: "10%" },
  footer: { marginTop: 12, fontSize: 10 },
});

type Lang = "fr" | "en";

const L: Record<Lang, Record<string, string>> = {
  fr: {
    title: "Liste de classe",
    klass: "Classe",
    year: "Année",
    num: "N°",
    matricule: "Matricule",
    lastName: "Nom",
    firstName: "Prénom",
    gender: "Sexe",
    total: "Effectif",
  },
  en: {
    title: "Class list",
    klass: "Class",
    year: "Year",
    num: "No.",
    matricule: "Student ID",
    lastName: "Last name",
    firstName: "First name",
    gender: "Gender",
    total: "Total",
  },
};

export type RosterStudent = {
  matricule: string;
  lastName: string;
  firstName: string;
  gender: string;
};

export type RosterDocumentProps = {
  lang: Lang;
  establishmentName: string;
  className: string;
  schoolYearLabel: string;
  students: RosterStudent[];
};

export function RosterDocument({
  lang,
  establishmentName,
  className,
  schoolYearLabel,
  students,
}: RosterDocumentProps) {
  const t = L[lang];
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{establishmentName}</Text>
          <Text style={styles.subtitle}>
            {t.title} — {t.klass} {className} — {t.year} {schoolYearLabel}
          </Text>
        </View>

        <View style={styles.table}>
          <View style={styles.row}>
            <Text style={[styles.hCell, styles.cNum]}>{t.num}</Text>
            <Text style={[styles.hCell, styles.cMat]}>{t.matricule}</Text>
            <Text style={[styles.hCell, styles.cName]}>{t.lastName}</Text>
            <Text style={[styles.hCell, styles.cFirst]}>{t.firstName}</Text>
            <Text style={[styles.hCell, styles.cSex]}>{t.gender}</Text>
          </View>
          {students.map((s, i) => (
            <View style={styles.row} key={s.matricule + i}>
              <Text style={[styles.cell, styles.cNum]}>{i + 1}</Text>
              <Text style={[styles.cell, styles.cMat]}>{s.matricule}</Text>
              <Text style={[styles.cell, styles.cName]}>{s.lastName}</Text>
              <Text style={[styles.cell, styles.cFirst]}>{s.firstName}</Text>
              <Text style={[styles.cell, styles.cSex]}>{s.gender}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.footer}>
          {t.total} : {students.length}
        </Text>
      </Page>
    </Document>
  );
}
