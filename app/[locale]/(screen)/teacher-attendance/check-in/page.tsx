import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckInScreen } from "@/components/teacher-attendance/check-in-screen";
import { requireRole } from "@/lib/auth/session";
import { ownsBriefcase } from "@/lib/briefcase/service";
import { FOLLOWERS } from "@/lib/teacher-attendance/rules";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacherAttendance.checkIn");
  return { title: t("title") };
}

export default async function CheckInPage({
  searchParams,
}: PageProps<"/[locale]/teacher-attendance/check-in">) {
  // Some of the administration teach too.
  const profile = await requireRole(...FOLLOWERS, "enseignant");
  const { code } = await searchParams;
  return (
    <CheckInScreen
      user={profile.id}
      code={typeof code === "string" ? code : undefined}
      classMode={ownsBriefcase(profile)}
    />
  );
}
