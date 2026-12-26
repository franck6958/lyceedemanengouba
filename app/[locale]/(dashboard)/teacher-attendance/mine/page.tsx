import { Power, UserX } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { schoolToday } from "@/lib/attendance";
import { requireRole } from "@/lib/auth/session";
import { getMine } from "@/lib/teacher-attendance/queries";
import { FOLLOWERS } from "@/lib/teacher-attendance/rules";
import { Mine } from "./mine";

export default async function MinePage() {
  const profile = await requireRole(...FOLLOWERS, "enseignant");
  const [t, tBook, locale] = await Promise.all([
    getTranslations("teacherAttendance"),
    getTranslations("lessonBook"),
    getLocale(),
  ]);
  const { staffId } = profile;
  if (!staffId) {
    return (
      <EmptyState
        icon={UserX}
        title={tBook("noRecordTitle")}
        text={t("errors.no_staff")}
      />
    );
  }
  const mine = await getMine({ ...profile, staffId }, locale);
  // Turned off, and nothing kept from before.
  if (mine.mode === "off" && !mine.past.length && !mine.excuses.length) {
    return (
      <EmptyState
        icon={Power}
        title={t("offTitle")}
        text={t("checkIn.hint.off")}
      />
    );
  }
  return <Mine userId={profile.id} today={schoolToday()} mine={mine} />;
}
