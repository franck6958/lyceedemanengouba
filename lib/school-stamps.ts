import "server-only";
import { prisma } from "@/lib/prisma";

/** The principal's signature and the school's seal, when they were given. */
export async function getStamps(establishmentId: string) {
  const rows = await prisma.schoolStamp.findMany({ where: { establishmentId } });
  const of = (kind: "signature" | "seal") => {
    const row = rows.find((r) => r.kind === kind);
    return row && Buffer.from(row.data);
  };
  return { signature: of("signature"), seal: of("seal") };
}

/** The principal's other stamps chosen for a kind of document. */
export async function getOtherStamps(
  establishmentId: string,
  use: "onReportCards" | "onCertificates" | "onHonourRolls" | "onSchoolCards"
) {
  const rows = await prisma.principalStamp.findMany({
    where: { establishmentId, [use]: true },
    select: { data: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => Buffer.from(r.data));
}
