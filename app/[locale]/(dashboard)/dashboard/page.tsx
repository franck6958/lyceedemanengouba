import { requireSession } from "@/lib/auth/session";
import { getOwnName } from "@/lib/user-name";
import { ParentDashboard } from "./parent-dashboard";
import { StaffDashboard } from "./staff-dashboard";
import { StudentDashboard } from "./student-dashboard";
import { TeacherDashboard } from "./teacher-dashboard";

export default async function DashboardPage() {
  const profile = await requireSession();
  if (profile.role === "parent") return <ParentDashboard profile={profile} />;
  if (profile.role === "eleve") return <StudentDashboard profile={profile} />;
  if (profile.role === "enseignant") {
    return <TeacherDashboard profile={profile} />;
  }

  const { name } = await getOwnName(profile);
  return <StaffDashboard profile={profile} name={name} />;
}
