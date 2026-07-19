import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { UsersManager, type UserRow } from "./users-manager";

export default async function UsersSettingsPage() {
  const profile = await requireRole(...ADMIN_ROLES);

  const [users, staff, students] = await Promise.all([
    prisma.user.findMany({
      where: { establishmentId: profile.establishmentId },
      include: { staff: true, student: true },
    }),
    prisma.staff.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { lastName: "asc" },
    }),
    prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { lastName: "asc" },
    }),
  ]);

  const rows: UserRow[] = users.map((u) => {
    const linked = u.staff ?? u.student;
    return {
      id: u.id,
      email: u.email,
      role: u.role,
      section_scope: u.sectionScope,
      linkedName: linked ? `${linked.lastName} ${linked.firstName}` : null,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Utilisateurs & Rôles</CardTitle>
      </CardHeader>
      <CardContent>
        <UsersManager users={rows} staff={staff} students={students} />
      </CardContent>
    </Card>
  );
}
