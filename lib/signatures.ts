import "server-only";
import { createElement, type ReactElement } from "react";
import {
  Document,
  type DocumentProps,
  Image as Picture,
  Page,
  renderToBuffer,
} from "@react-pdf/renderer";
import { logAudit } from "@/lib/audit";
import type { SessionProfile } from "@/lib/auth/session";
import { isPng, STAMP_MAX_BYTES } from "@/lib/png";
import { prisma } from "@/lib/prisma";
import { getStamps } from "@/lib/school-stamps";
import { mayUseSeal } from "@/lib/seal-rules";

/** A signature and a stamp, when they were given. */
export type Marks = { signature?: Buffer; seal?: Buffer };

/** What the school puts on a document. */
export type SchoolMarks = Marks & {
  /** The principal's other stamps chosen for this document. */
  others: Buffer[];
};

export const pngUrl = (png?: Buffer) =>
  png ? `data:image/png;base64,${png.toString("base64")}` : null;

/** The picture of a form, or null when no document could show it. */
export async function readStamp(formData: FormData) {
  const kind = formData.get("kind");
  const file = formData.get("image");
  if (
    (kind !== "signature" && kind !== "seal") ||
    !(file instanceof File) ||
    file.size > STAMP_MAX_BYTES
  ) {
    return null;
  }
  const data = new Uint8Array(await file.arrayBuffer());
  if (!isPng(data)) return null;
  try {
    // A damaged picture would later break every document it is on.
    await renderToBuffer(
      createElement(
        Document,
        null,
        createElement(
          Page,
          null,
          createElement(Picture, {
            src: { data: Buffer.from(data), format: "png" },
          })
        )
      ) as ReactElement<DocumentProps>
    );
  } catch {
    return null;
  }
  return { kind: kind as "signature" | "seal", data };
}

/** What each account signs with. */
export async function getUserMarks(userIds: string[]) {
  const rows = await prisma.userSignature.findMany({
    where: { userId: { in: [...new Set(userIds)] } },
  });
  const marks = new Map<string, Marks>();
  for (const { userId, kind, data } of rows) {
    marks.set(userId, { ...marks.get(userId), [kind]: Buffer.from(data) });
  }
  return marks;
}

/** The same, from the staff records that lessons and subjects name. */
export async function getStaffMarks(staffIds: string[]) {
  const users = await prisma.user.findMany({
    where: { staffId: { in: [...new Set(staffIds)] } },
    select: { id: true, staffId: true },
  });
  const marks = await getUserMarks(users.map((u) => u.id));
  return new Map(users.map((u) => [u.staffId!, marks.get(u.id) ?? {}]));
}

/**
 * The principal's signature and the school's seal for one document, or nothing
 * when this person may not use them: the place then stays empty. Every use is
 * written in the audit log.
 */
export async function takeSchoolStamps(
  profile: SessionProfile,
  klass: { mainTeacherId: string | null },
  document: "report_card" | "class_report_cards" | "certificate" | "school_cards",
  entityId: string,
  about: Record<string, string>
): Promise<SchoolMarks> {
  const granted = await prisma.sealGrant.count({ where: { userId: profile.id } });
  if (!mayUseSeal(profile, granted > 0, klass)) return { others: [] };
  const { establishmentId } = profile;
  const [{ seal, signature }, others] = await Promise.all([
    getStamps(establishmentId),
    // A school card only has room for the seal.
    document === "school_cards"
      ? []
      : prisma.principalStamp.findMany({
          where: {
            establishmentId,
            ...(document === "certificate"
              ? { onCertificates: true }
              : { onReportCards: true }),
          },
          select: { data: true },
          orderBy: { createdAt: "asc" },
        }),
  ]);
  const stamps: SchoolMarks = {
    seal,
    ...(document !== "school_cards" && { signature }),
    others: others.map((o) => Buffer.from(o.data)),
  };
  if (stamps.seal || stamps.signature || stamps.others.length > 0) {
    await logAudit(profile, "use_seal", document, entityId, about);
  }
  return stamps;
}
