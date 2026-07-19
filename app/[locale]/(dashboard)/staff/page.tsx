import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { StaffManager } from "./staff-manager";

export default async function StaffPage() {
  const profile = await requireRole(...ADMIN_ROLES);

  const staff = await prisma.staff.findMany({
    where: { establishmentId: profile.establishmentId },
    orderBy: { lastName: "asc" },
  });

  return (
    <Card>
      <CardContent className="pt-6">
        <StaffManager staff={staff} canManage={true} />
      </CardContent>
    </Card>
  );
}
