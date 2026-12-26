import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createTranslator } from "next-intl";
import { logAudit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { roomUrl } from "@/lib/teacher-attendance/room-code";
import { DECIDERS } from "@/lib/teacher-attendance/rules";
import { CodesDocument } from "./codes-document";

/** One sheet per room, to put on its wall. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> }
) {
  const profile = await requireSession();
  if (!DECIDERS.includes(profile.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("room") ?? undefined;
  const locale = (await params).locale === "en" ? "en" : "fr";
  const [rooms, messages] = await Promise.all([
    prisma.room.findMany({
      where: { establishmentId: profile.establishmentId, id },
    }),
    import(`@/messages/${locale}.json`).then((m) => m.default),
  ]);
  if (rooms.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const byName = new Intl.Collator("fr", { numeric: true });
  const t = createTranslator({
    locale,
    messages,
    namespace: "teacherAttendance.print",
  });
  const pdf = await renderToBuffer(
    createElement(CodesDocument, {
      title: t("title"),
      how: t("how"),
      note: t("note"),
      rooms: rooms
        .sort((a, b) => byName.compare(a.name, b.name))
        .map((r) => ({
          id: r.id,
          name: r.name,
          url: roomUrl(r.id, r.codeVersion),
        })),
    }) as unknown as ReactElement<DocumentProps>
  );
  await logAudit(profile, "print_codes", "room", id, { rooms: rooms.length });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="codes-salles.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
