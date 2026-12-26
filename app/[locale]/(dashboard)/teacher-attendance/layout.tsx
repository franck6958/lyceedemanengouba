import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  AttendanceTabs,
  type AttendanceTab,
} from "@/components/teacher-attendance/tabs";
import { requireRole } from "@/lib/auth/session";
import { getPendingExcuseCount } from "@/lib/teacher-attendance/queries";
import { DECIDERS, FOLLOWERS } from "@/lib/teacher-attendance/rules";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacherAttendance");
  return { title: t("title") };
}

export default async function TeacherAttendanceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(...FOLLOWERS, "enseignant");
  const follows = FOLLOWERS.includes(profile.role);
  const decides = DECIDERS.includes(profile.role);
  const [t, pending] = await Promise.all([
    getTranslations("teacherAttendance"),
    decides ? getPendingExcuseCount(profile.establishmentId) : 0,
  ]);
  const tabs: AttendanceTab[] = [
    ...(follows ? (["board"] as const) : []),
    ...(decides ? (["excuses", "report"] as const) : []),
    // Some of the administration teach too.
    ...(follows && profile.staffId ? (["mine"] as const) : []),
    ...(decides ? (["settings"] as const) : []),
  ];
  return (
    <div className="lesson-book flex flex-col gap-5">
      <h1 className="text-2xl font-bold">{t(follows ? "title" : "tabs.mine")}</h1>
      {tabs.length > 1 && (
        <AttendanceTabs
          tabs={tabs.map((key) => ({
            key,
            count: key === "excuses" ? pending : undefined,
          }))}
        />
      )}
      {children}
    </div>
  );
}
