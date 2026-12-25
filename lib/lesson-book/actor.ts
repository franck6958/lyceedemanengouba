import "server-only";
import { cache } from "react";
import type { SessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type { Actor } from "./rules";

/** The signed-in person, with the subjects they follow. */
export const getActor = cache(async (p: SessionProfile): Promise<Actor> => {
  const leads =
    p.role === "enseignant" && p.staffId
      ? await prisma.subjectLead.findMany({
          where: { staffId: p.staffId },
          select: { subjectId: true },
        })
      : [];
  return {
    id: p.id,
    role: p.role,
    staffId: p.staffId,
    leads: leads.map((l) => l.subjectId),
  };
});
