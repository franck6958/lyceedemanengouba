import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { SCHOOL } from "@/lib/school";

export type PublicContact = {
  address: string;
  phones: string[];
  email: string | null;
};

// Cached so that anonymous visits to the home page don't each hit the database.
const loadContact = unstable_cache(
  () =>
    prisma.establishment.findFirst({
      orderBy: { createdAt: "asc" },
      select: { address: true, phone: true, email: true },
    }),
  ["public-contact"],
  { revalidate: 300 }
);

/**
 * School contact details for the public home page, as entered in the
 * establishment settings. An empty address or phone number falls back to the
 * official one, also when the database is unreachable: the home page must
 * still render.
 */
export async function getPublicContact(): Promise<PublicContact> {
  const row = await loadContact().catch((error) => {
    console.error("Could not load the public contact details", error);
    return null;
  });
  // The settings field is free text and may hold several numbers.
  const phones = (row?.phone ?? "")
    .split(/[/,;]/)
    .map((phone) => phone.trim())
    .filter(Boolean);
  return {
    address: row?.address?.trim() || SCHOOL.city,
    phones: phones.length > 0 ? phones : [SCHOOL.phone],
    email: row?.email?.trim() || null,
  };
}
