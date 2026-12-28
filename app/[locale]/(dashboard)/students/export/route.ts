import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { buildXlsx, XLSX_CONTENT_TYPE } from "@/lib/exports";
import { formatDate } from "@/lib/format";

export async function GET() {
  const profile = await requireRole(...ADMIN_ROLES);

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  const students = await prisma.student.findMany({
    where: { establishmentId: profile.establishmentId },
    include: {
      enrollments: {
        where: { schoolYearId: currentYear?.id ?? "" },
        include: { class: true },
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  const rows = students.map((s) => ({
    matricule: s.matricule,
    lastName: s.lastName,
    firstName: s.firstName,
    gender: s.gender ?? "",
    dob: s.dob ? formatDate(s.dob) : "",
    pob: s.pob ?? "",
    className: s.enrollments[0]?.class.name ?? "",
  }));

  const data = await buildXlsx(
    "Eleves",
    [
      { header: "Matricule", key: "matricule", width: 18 },
      { header: "Nom", key: "lastName", width: 20 },
      { header: "Prénom", key: "firstName", width: 20 },
      { header: "Sexe", key: "gender", width: 8 },
      { header: "Naissance", key: "dob", width: 14 },
      { header: "Lieu de naissance", key: "pob", width: 20 },
      { header: "Classe", key: "className", width: 14 },
    ],
    rows
  );

  return new NextResponse(data, {
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": 'attachment; filename="eleves.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
