import { NextResponse } from "next/server";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeEstablishmentStats } from "@/lib/stats";
import { buildXlsx, XLSX_CONTENT_TYPE } from "@/lib/exports";

export async function GET() {
  const profile = await requireRole(...ADMIN_ROLES);
  const stats = await computeEstablishmentStats(profile.establishmentId);

  const rows = stats.classStats.map((c) => ({
    className: c.className,
    studentCount: c.studentCount,
    gradedCount: c.gradedCount,
    passRate: c.passRate === null ? "" : `${c.passRate.toFixed(0)}%`,
  }));

  const data = await buildXlsx(
    "Statistiques",
    [
      { header: "Classe", key: "className", width: 20 },
      { header: "Effectif", key: "studentCount", width: 12 },
      { header: "Élèves notés", key: "gradedCount", width: 14 },
      { header: "Taux de réussite", key: "passRate", width: 16 },
    ],
    rows
  );

  return new NextResponse(data, {
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": 'attachment; filename="statistiques.xlsx"',
    },
  });
}
