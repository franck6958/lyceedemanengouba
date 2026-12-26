import { setRequestLocale } from "next-intl/server";
import type { Locale } from "next-intl";
import { OfflineCheckIn } from "./offline-check-in";

/** Kept on the teacher's device: static, with nothing personal in it. */
export default async function OfflineCheckInPage({
  params,
}: PageProps<"/[locale]/offline/check-in">) {
  setRequestLocale((await params).locale as Locale);
  return <OfflineCheckIn />;
}
