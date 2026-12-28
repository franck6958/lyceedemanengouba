import { createElement, type ReactElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { logAudit } from "@/lib/audit";
import { getSessionProfile } from "@/lib/auth/session";
import { safeFilename } from "@/lib/exports";
import { prisma } from "@/lib/prisma";
import { canDownloadCards, getClassCards } from "@/lib/school-cards";
import { takeSchoolStamps } from "@/lib/signatures";
import { TEST_PHOTO_DATA } from "@/lib/test-photos";
import { SchoolCardsDocument } from "./school-cards-document";

// A full class has some sixty photos.
export const maxDuration = 60;

/** School cards of a whole class, ten per A4 sheet. With ?only=complete, those
 *  with something missing are left out. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const { classId } = await params;
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const klass = await prisma.class.findFirst({
    where: {
      id: classId,
      establishmentId: profile.establishmentId,
      schoolYear: { isCurrent: true },
    },
    select: { name: true, mainTeacherId: true },
  });
  // The same answer for a class that does not exist: nothing to learn here.
  if (!klass || !canDownloadCards(profile, klass)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const onlyComplete = request.nextUrl.searchParams.get("only") === "complete";
  const cards = (await getClassCards(classId)).filter(
    (card) => !onlyComplete || card.missing.length === 0
  );
  if (cards.length === 0) {
    return NextResponse.json({ error: "no_cards" }, { status: 404 });
  }
  const photos = new Map(
    (
      await prisma.studentPhoto.findMany({
        where: { studentId: { in: cards.map((card) => card.studentId) } },
        select: { studentId: true, data: true },
      })
    ).map((photo) => [photo.studentId, Buffer.from(photo.data)])
  );

  const { seal, signature, others } = await takeSchoolStamps(
    profile,
    klass,
    "school_cards",
    classId,
    { class: klass.name }
  );
  const pdf = await renderToBuffer(
    createElement(SchoolCardsDocument, {
      seal,
      signature,
      others,
      title: `Cartes scolaires - ${klass.name}`,
      cards: cards.map((card) => ({
        ...card,
        photo:
          photos.get(card.studentId) ??
          (card.testPhoto && card.gender
            ? Buffer.from(TEST_PHOTO_DATA[card.gender], "base64")
            : null),
      })),
    }) as unknown as ReactElement<DocumentProps>
  );
  await logAudit(profile, "download", "school_cards", classId, {
    class: klass.name,
    cards: cards.length,
  });

  // Streamed: the host refuses whole answers above 4.5 MB.
  return new NextResponse(new Blob([new Uint8Array(pdf)]).stream(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFilename(`cartes-scolaires-${klass.name}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
