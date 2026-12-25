"use server";

import { createElement, type ReactElement } from "react";
import { revalidatePath } from "next/cache";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { logAudit } from "@/lib/audit";
import { ADMIN_ROLES, requireActionProfile } from "@/lib/auth/session";
import { isPng, STAMP_MAX_BYTES } from "@/lib/png";
import { prisma } from "@/lib/prisma";
import { HonourCertificateDocument } from "../../students/[id]/honour-certificate/honour-certificate-document";

/** Saves the principal's signature or the school's seal. */
export async function saveStamp(formData: FormData) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const kind = formData.get("kind");
  const file = formData.get("image");
  if (
    (kind !== "signature" && kind !== "seal") ||
    !(file instanceof File) ||
    file.size > STAMP_MAX_BYTES
  ) {
    return { error: "invalid" as const };
  }
  const data = new Uint8Array(await file.arrayBuffer());
  if (!isPng(data)) return { error: "invalid" as const };
  try {
    // A damaged picture would later break every document it is on.
    await renderToBuffer(
      createElement(HonourCertificateDocument, {
        title: "",
        certificates: [
          {
            lastName: "A",
            firstName: "B",
            className: "C",
            series: null,
            average: 12,
            termName: "T",
            year: "Y",
            issuedOn: new Date(),
          },
        ],
        [kind]: Buffer.from(data),
      }) as unknown as ReactElement<DocumentProps>
    );
  } catch {
    return { error: "invalid" as const };
  }

  const { establishmentId } = profile;
  await prisma.schoolStamp.upsert({
    where: { establishmentId_kind: { establishmentId, kind } },
    create: { establishmentId, kind, data },
    update: { data },
  });
  await logAudit(profile, "update", "school_stamp", establishmentId, { kind });
  revalidatePath("/", "layout");
  return { success: true as const };
}
