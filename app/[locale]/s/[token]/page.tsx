import { redirect } from "@/i18n/navigation";

/** What the code on the wall of a room opens, scanned with the phone's own
 *  camera. */
export default async function RoomPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  redirect({
    href: `/teacher-attendance/check-in?code=${encodeURIComponent(token)}`,
    locale,
  });
}
