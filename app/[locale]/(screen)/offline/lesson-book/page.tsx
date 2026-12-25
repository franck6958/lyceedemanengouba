import { setRequestLocale } from "next-intl/server";
import type { Locale } from "next-intl";
import { OfflineBook } from "./offline-book";

/** Kept on the teacher's device: static, with nothing personal in it. What it
 *  shows comes from the device itself. */
export default async function OfflineLessonBookPage({
  params,
}: PageProps<"/[locale]/offline/lesson-book">) {
  setRequestLocale((await params).locale as Locale);
  return <OfflineBook />;
}
