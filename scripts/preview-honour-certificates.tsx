// Draws sample rolls of honour with invented students, to check the layout.
// Reads nothing from the database.
//
// Usage:
//   npx tsx scripts/preview-honour-certificates.tsx <output folder>

import { mkdirSync } from "node:fs";
import path from "node:path";
import { renderToFile } from "@react-pdf/renderer";
import { HonourCertificateDocument } from "../app/[locale]/(dashboard)/students/[id]/honour-certificate/honour-certificate-document";
import type { HonourCertificate } from "../lib/honour-certificate";

const base = { year: "2026/2027", issuedOn: new Date("2026-12-18T10:00:00Z") };
const samples: Record<string, HonourCertificate> = {
  "1-nom-courant": {
    ...base,
    lastName: "Exemple Ndongo",
    firstName: "Marie Claire",
    className: "Tle C",
    series: "C",
    average: 15.42,
    termName: "Trimestre 1",
  },
  "2-nom-long": {
    ...base,
    lastName: "Exemple Tchouankeu Ngamaleu",
    firstName: "Emmanuel Christian Désiré Junior",
    className: "Lower Sixth Arts",
    series: "Arts",
    average: 12,
    termName: "Trimestre 1",
  },
  "3-nom-court-sans-serie": {
    ...base,
    lastName: "Test",
    firstName: "Éva",
    className: "6ème",
    series: null,
    average: 18.05,
    termName: "Trimestre 1",
  },
  "4-largeur-extreme": {
    ...base,
    lastName: "MWAMMWOMMOWAMWAMMWOMMOW MMOWAMMWOMO",
    firstName: "Maximilienne-Wilhelmine Marie-Emmanuelle Dominique",
    className: "1ère C2",
    series: "C",
    average: 13.5,
    termName: "Troisième trimestre",
  },
};

async function main() {
  const folder = path.resolve(process.argv[2] ?? ".");
  mkdirSync(folder, { recursive: true });
  for (const [name, certificate] of Object.entries(samples)) {
    await renderToFile(
      <HonourCertificateDocument
        title="Tableau d'honneur (aperçu fictif)"
        certificates={[certificate]}
      />,
      path.join(folder, `${name}.pdf`)
    );
  }
}

main();
