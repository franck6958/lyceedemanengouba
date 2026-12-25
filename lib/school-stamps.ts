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
