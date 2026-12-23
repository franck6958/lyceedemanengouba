import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";

export type PublicContact = {
  address: string | null;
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
 * establishment settings. Null when none are set, or when the database is
 * unreachable: the home page must still render.
 */
export async function getPublicContact(): Promise<PublicContact | null> {
  try {
    const row = await loadContact();
    const contact = {
      address: row?.address?.trim() || null,
      // The settings field is free text and may hold several numbers.
      phones: (row?.phone ?? "")
        .split(/[/,;]/)
        .map((phone) => phone.trim())
        .filter(Boolean),
      email: row?.email?.trim() || null,
    };
    return contact.address || contact.phones.length > 0 || contact.email
      ? contact
      : null;
  } catch (error) {
    console.error("Could not load the public contact details", error);
    return null;
  }
}
