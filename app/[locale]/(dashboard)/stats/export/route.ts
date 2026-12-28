import { NextResponse } from "next/server";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeEstablishmentStats } from "@/lib/stats";
import { buildWorkbook, XLSX_CONTENT_TYPE } from "@/lib/exports";

const pct = (v: number | null) => (v === null ? "" : `${v.toFixed(0)}%`);

export async function GET() {
  const profile = await requireRole(...ADMIN_ROLES);
  const stats = await computeEstablishmentStats(profile.establishmentId);

  const data = await buildWorkbook([
    {
      name: "Classes",
      columns: [
        { header: "Classe", key: "className", width: 20 },
        { header: "Effectif", key: "studentCount", width: 12 },
        { header: "Élèves notés", key: "gradedCount", width: 14 },
        { header: "Taux de réussite", key: "passRate", width: 16 },
      ],
      rows: stats.classStats.map((c) => ({
        className: c.className,
        studentCount: c.studentCount,
        gradedCount: c.gradedCount,
        passRate: pct(c.passRate),
      })),
    },
    {
      name: "Matières",
      columns: [
        { header: "Matière", key: "name", width: 24 },
        { header: "Élèves notés", key: "gradedCount", width: 14 },
        { header: "Taux de réussite", key: "passRate", width: 16 },
      ],
      rows: stats.subjectStats.map((s) => ({
        name: s.nameFr,
        gradedCount: s.gradedCount,
        passRate: pct(s.passRate),
      })),
    },
    {
      name: "Sections",
      columns: [
        { header: "Section", key: "name", width: 24 },
        { header: "Effectif", key: "studentCount", width: 12 },
        { header: "Taux de réussite", key: "passRate", width: 16 },
      ],
      rows: stats.sectionStats.map((s) => ({
        name: s.nameFr,
        studentCount: s.studentCount,
        passRate: pct(s.passRate),
      })),
    },
  ]);

  return new NextResponse(data, {
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": 'attachment; filename="statistiques.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
