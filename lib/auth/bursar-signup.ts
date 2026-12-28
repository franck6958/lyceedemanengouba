import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * The public form offers the bursar's function until the school has a bursar's
 * account, open or closed. From then on only the administration adds another,
 * in Settings → Users & Roles.
 */
export async function bursarSignupOpen(): Promise<boolean> {
  try {
    const establishment = await prisma.establishment.findFirst({
      orderBy: { createdAt: "asc" },
      select: { users: { where: { role: "intendant" }, select: { id: true }, take: 1 } },
    });
    return establishment?.users.length === 0;
  } catch (error) {
    // The sign-in page must still render without the database.
    console.error("Could not tell whether the school has a bursar", error);
    return false;
  }
}
