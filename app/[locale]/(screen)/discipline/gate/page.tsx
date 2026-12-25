import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { GATE_ROLES, getGateDay } from "@/lib/gate";
import { RECENT } from "@/lib/gate-types";
import { GateScreen } from "./gate-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("gate");
  return { title: t("title") };
}

export default async function GatePage() {
  const profile = await requireRole(...GATE_ROLES);
  const day = await getGateDay(profile.establishmentId, RECENT);
  return <GateScreen {...day} />;
}
