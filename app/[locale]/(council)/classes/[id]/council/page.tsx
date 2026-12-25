import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { COUNCIL_ROLES, requireRole } from "@/lib/auth/session";
import { getPrintableTerms } from "@/lib/class-report-cards";
import { getCouncilRoom } from "@/lib/council-room";
import { prisma } from "@/lib/prisma";
import { CouncilRoom } from "./council-room";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ term?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("council");
  return { title: t("title") };
}

export default async function CouncilPage({ params, searchParams }: Props) {
  const profile = await requireRole(...COUNCIL_ROLES);
  const [{ id }, { term: termId }, locale] = await Promise.all([
    params,
    searchParams,
    getLocale(),
  ]);
  const klass = await prisma.class.findFirst({
    where: { id, establishmentId: profile.establishmentId },
    select: {
      id: true,
      name: true,
      schoolYearId: true,
      sectionId: true,
      section: { select: { code: true } },
    },
  });
  if (!klass) notFound();

  // Without an address of its own, the council looks at the latest term.
  const terms = await getPrintableTerms(klass);
  const term = termId ? terms.find((t) => t.id === termId) : terms.at(-1);
  if (!term) notFound();

  // Remarks are written in the language the report card is printed in.
  const remarkLang = klass.section.code === "EN" ? "en" : "fr";
  const room = await getCouncilRoom(klass, term.id, {
    remark: remarkLang,
    screen: locale === "en" ? "en" : "fr",
  });
  if (!room || room.students.length === 0) notFound();

  return (
    <CouncilRoom
      classId={klass.id}
      className={klass.name}
      term={term}
      remarkLang={remarkLang}
      room={room}
    />
  );
}
