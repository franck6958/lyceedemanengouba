import { routing } from "@/i18n/routing";
import { getSessionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

/** The language chosen in the menu: messages are then sent in it. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const locale = routing.locales.find((l) => l === body?.locale);
  if (!locale) return new Response(null, { status: 400 });
  const profile = await getSessionProfile();
  if (profile && profile.preferredLocale !== locale) {
    await prisma.user.updateMany({
      where: { id: profile.id },
      data: { preferredLocale: locale },
    });
  }
  return new Response(null, { status: 204 });
}
