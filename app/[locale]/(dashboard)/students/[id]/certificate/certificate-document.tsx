import { PdfQr } from "@/components/pdf-qr";
import { Document, Image as Picture, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 11, fontFamily: "Helvetica", lineHeight: 1.5 },
  header: { marginBottom: 8, textAlign: "center" },
  estName: { fontSize: 14, fontWeight: 700 },
  estAddr: { fontSize: 9, color: "#555555" },
  title: {
    marginTop: 28,
    marginBottom: 24,
    textAlign: "center",
    fontSize: 15,
    fontWeight: 700,
    textDecoration: "underline",
  },
  body: { textAlign: "justify" },
  footer: {
    marginTop: 48,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sign: { marginTop: 40, fontWeight: 700 },
});

type Lang = "fr" | "en";

export type CertificateDocumentProps = {
  lang: Lang;
  establishmentName: string;
  establishmentAddress: string;
  studentName: string;
  matricule: string;
  dob: string;
  pob: string;
  className: string;
  schoolYearLabel: string;
  issuedAt: string;
  checkUrl: string;
  /** The principal's, for those who may use them. */
  signature?: Buffer;
  seal?: Buffer;
  others: Buffer[];
};

export function CertificateDocument(p: CertificateDocumentProps) {
  const born =
    p.lang === "en"
      ? [p.dob && `born on ${p.dob}`, p.pob && `in ${p.pob}`]
          .filter(Boolean)
          .join(" ")
      : [p.dob && `né(e) le ${p.dob}`, p.pob && `à ${p.pob}`]
          .filter(Boolean)
          .join(" ");

  const title =
    p.lang === "en" ? "ENROLMENT CERTIFICATE" : "CERTIFICAT DE SCOLARITÉ";

  const body =
    p.lang === "en"
      ? `The Principal of ${p.establishmentName} certifies that the student ${p.studentName}, student ID ${p.matricule}${born ? ", " + born : ""}, is duly enrolled in class ${p.className} for the ${p.schoolYearLabel} school year.\n\nThis certificate is issued to the student to serve and be valid as needed.`
      : `Le Proviseur du ${p.establishmentName} certifie que l'élève ${p.studentName}, matricule ${p.matricule}${born ? ", " + born : ""}, est régulièrement inscrit(e) en classe de ${p.className} au titre de l'année scolaire ${p.schoolYearLabel}.\n\nEn foi de quoi le présent certificat lui est délivré pour servir et valoir ce que de droit.`;

  const issued =
    p.lang === "en" ? `Issued on ${p.issuedAt}` : `Fait le ${p.issuedAt}`;
  const signer = p.lang === "en" ? "The Principal" : "Le Proviseur";

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.estName}>{p.establishmentName}</Text>
          {p.establishmentAddress ? (
            <Text style={styles.estAddr}>{p.establishmentAddress}</Text>
          ) : null}
        </View>

        <Text style={styles.title}>{title}</Text>

        <Text style={styles.body}>{body}</Text>

        <View style={styles.footer}>
          <PdfQr
            url={p.checkUrl}
            caption={
              p.lang === "en"
                ? "Scan to check"
                : "Scannez pour vérifier"
            }
            size={84}
          />
          <View style={{ alignItems: "flex-end" }}>
            <Text>{issued}</Text>
            <Text style={styles.sign}>{signer}</Text>
            {(p.signature || p.seal) && (
              <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center" }}>
                {p.seal && (
                  <Picture
                    src={{ data: p.seal, format: "png" }}
                    style={{ width: 100, height: 100, objectFit: "contain" }}
                  />
                )}
                {p.signature && (
                  <Picture
                    src={{ data: p.signature, format: "png" }}
                    style={{ width: 130, height: 60, marginLeft: -14, objectFit: "contain" }}
                  />
                )}
              </View>
            )}
            {p.others.length > 0 && (
              <View style={{ marginTop: 8, flexDirection: "row" }}>
                {p.others.map((data, i) => (
                  <Picture
                    key={i}
                    src={{ data, format: "png" }}
                    style={{ width: 105, height: 52, marginLeft: 6, objectFit: "contain" }}
                  />
                ))}
              </View>
            )}
          </View>
        </View>
      </Page>
    </Document>
  );
}
