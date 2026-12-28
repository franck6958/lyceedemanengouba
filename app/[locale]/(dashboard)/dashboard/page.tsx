import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requireAccount } from "@/lib/auth/session";
import { getOwnName } from "@/lib/user-name";
import { ParentDashboard } from "./parent-dashboard";
import { StaffDashboard } from "./staff-dashboard";
import { StudentDashboard } from "./student-dashboard";
import { TeacherDashboard } from "./teacher-dashboard";

export default async function DashboardPage() {
  const profile = await requireAccount();
  if (profile.role === "intendant") {
    return redirect({ href: "/intendance", locale: await getLocale() });
  }
  if (profile.role === "parent") return <ParentDashboard profile={profile} />;
  if (profile.role === "eleve") return <StudentDashboard profile={profile} />;
  if (profile.role === "enseignant") {
    return <TeacherDashboard profile={profile} />;
  }

  const { name } = await getOwnName(profile);
  return <StaffDashboard profile={profile} name={name} />;
}
