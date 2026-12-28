import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getCodeClasses, takeCoupons } from "@/lib/access-codes";
import { logAudit } from "@/lib/audit";
import { getSessionProfile } from "@/lib/auth/session";
import { safeFilename } from "@/lib/exports";
import { CouponsDocument } from "./coupons-document";

// A level can have several hundred pupils.
export const maxDuration = 60;

/** Coupons of a class or of a whole level, ten per A4 sheet:
 *  ?kind=pupil|parent and class=… or level=… */
export async function GET(request: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const asked = request.nextUrl.searchParams;
  const classId = asked.get("class");
  const level = asked.get("level");
  // Only among the classes the user may give codes to.
  const classes = (await getCodeClasses(profile)).filter((c) =>
    classId ? c.id === classId : level !== null && c.level === level
  );
  if (classes.length === 0) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const kind = asked.get("kind");
  if (kind !== "pupil" && kind !== "parent") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const coupons = await takeCoupons(classes.map((c) => c.id), kind);
  if (coupons.length === 0) {
    return NextResponse.json({ error: "no_coupons" }, { status: 404 });
  }
  const name = classId ? classes[0].name : level!;
  const pdf = await renderToBuffer(
    createElement(CouponsDocument, {
      title: `Codes ${kind === "pupil" ? "élèves" : "parents"} - ${name}`,
      coupons,
    }) as unknown as ReactElement<DocumentProps>
  );
  await logAudit(profile, "download", "access_codes", classId ?? undefined, {
    kind,
    class: name,
    coupons: coupons.length,
  });

  // Streamed: the host refuses whole answers above 4.5 MB.
  return new NextResponse(new Blob([new Uint8Array(pdf)]).stream(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFilename(`codes-${kind === "pupil" ? "eleves" : "parents"}-${name}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
