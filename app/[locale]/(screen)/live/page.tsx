import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { COUNCIL_ROLES, requireRole } from "@/lib/auth/session";
import { getLiveSchool } from "@/lib/live";
import { LiveScreen } from "./live-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("live");
  return { title: t("title") };
}

/** Left open on a screen of the principal's office. */
export default async function LivePage() {
  const profile = await requireRole(...COUNCIL_ROLES);
  return <LiveScreen school={await getLiveSchool(profile)} />;
}
