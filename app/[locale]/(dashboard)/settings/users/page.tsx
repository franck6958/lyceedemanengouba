import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { inspectorMayEnter } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { getPendingRequests } from "@/lib/account-requests";
import { AccountRequests } from "./account-requests";
import { NewUserDialog } from "./new-user-dialog";
import type { UserRow } from "./types";
import { UsersManager } from "./users-manager";

const personName = { firstName: true, lastName: true } as const;

export default async function UsersSettingsPage() {
  const profile = await requireRole(...ADMIN_ROLES);

  const t = await getTranslations("settings.users");

  const [users, staff, students, guardians, requests] = await Promise.all([
    prisma.user.findMany({
      where: { establishmentId: profile.establishmentId },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        sectionScope: true,
        lockedUntil: true,
        disabledAt: true,
        secondFactor: { select: { enabledAt: true } },
        inspectorAccess: { select: { startsOn: true, endsOn: true } },
        staffId: true,
        studentId: true,
        guardianId: true,
        staff: { select: personName },
        student: { select: personName },
        guardian: { select: personName },
      },
      // The list is paged: without an order, rows could change page.
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    prisma.staff.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { id: true, ...personName },
      orderBy: { lastName: "asc" },
    }),
    prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { id: true, matricule: true, ...personName },
      orderBy: { lastName: "asc" },
    }),
    prisma.guardian.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { lastName: "asc" },
      select: {
        id: true,
        ...personName,
        students: { select: { student: { select: personName } } },
      },
    }),
    getPendingRequests(profile.establishmentId),
  ]);

  // A staff / student / guardian record can back at most one account
  // (each id is @unique on User). Hide the ones already taken so the admin
  // never picks a link that the database would reject.
  const takenStaff = new Set(users.map((u) => u.staffId).filter(Boolean));
  const takenStudent = new Set(users.map((u) => u.studentId).filter(Boolean));
  const takenGuardian = new Set(users.map((u) => u.guardianId).filter(Boolean));

  const availableStaff = staff.filter((s) => !takenStaff.has(s.id));
  const availableStudents = students.filter((s) => !takenStudent.has(s.id));
  const availableGuardians = guardians
    .filter((g) => !takenGuardian.has(g.id))
    .map((g) => ({
      id: g.id,
      firstName: g.firstName,
      lastName: g.lastName,
      children: g.students.map(
        (link) => `${link.student.lastName} ${link.student.firstName}`
      ),
    }));

  const now = new Date();
  const rows: UserRow[] = users.map((u) => {
    const linked = u.staff ?? u.student ?? u.guardian;
    return {
      id: u.id,
      email: u.email,
      role: u.role,
      section_scope: u.sectionScope,
      displayName: linked ? null : u.displayName,
      linkedTo: u.staff
        ? "staff"
        : u.student
          ? "student"
          : u.guardian
            ? "guardian"
            : null,
      linkedName: linked ? `${linked.lastName} ${linked.firstName}` : null,
      locked: u.lockedUntil ? u.lockedUntil > now : false,
      secondStep: !!u.secondFactor?.enabledAt,
      disabled: u.disabledAt !== null,
      active:
        u.disabledAt === null &&
        (u.role !== "inspecteur" || inspectorMayEnter(u.inspectorAccess)),
    };
  });

  const isSuperAdmin = profile.role === "super_admin";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("title")}
            </h1>
            <Badge className="px-3 py-1 tabular-nums">
              {t("total", { count: rows.length })}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <NewUserDialog
          staff={availableStaff}
          students={availableStudents}
          guardians={availableGuardians}
          canManageSuperAdmins={isSuperAdmin}
        />
      </header>
      <AccountRequests requests={requests} isSuperAdmin={isSuperAdmin} />
      <UsersManager
        users={rows}
        staff={availableStaff}
        students={availableStudents}
        guardians={availableGuardians}
        currentUserId={profile.id}
        canManageSuperAdmins={isSuperAdmin}
      />
    </div>
  );
}
