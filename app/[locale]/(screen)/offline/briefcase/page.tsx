import type { Locale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { OfflineBriefcase } from "./offline-briefcase";

/** Kept on the teacher's device: static, with nothing personal in it. The
 *  courses it shows come from the device itself. */
export default async function OfflineBriefcasePage({
  params,
}: PageProps<"/[locale]/offline/briefcase">) {
  setRequestLocale((await params).locale as Locale);
  return <OfflineBriefcase />;
}
