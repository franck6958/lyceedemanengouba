import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth/session";
import { ParentDashboard } from "./parent-dashboard";
import { StaffDashboard } from "./staff-dashboard";
import { StudentDashboard } from "./student-dashboard";
import { TeacherDashboard } from "./teacher-dashboard";

function displayName(email: string | null): string {
  const local = (email ?? "").split("@")[0] ?? "";
  if (!local) return "";
  return local
    .split(/[.\-_+]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function DashboardPage() {
  const profile = await requireSession();
  if (profile.role === "parent") return <ParentDashboard profile={profile} />;
  if (profile.role === "eleve") return <StudentDashboard profile={profile} />;
  if (profile.role === "enseignant") {
    return <TeacherDashboard profile={profile} />;
  }

  const t = await getTranslations("app");
  return (
    <StaffDashboard
      profile={profile}
      fallbackName={displayName(profile.email) || t("name")}
    />
  );
}
