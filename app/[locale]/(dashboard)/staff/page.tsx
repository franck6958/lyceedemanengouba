import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { StaffManager } from "./staff-manager";

export default async function StaffPage() {
  const profile = await requireRole(...ADMIN_ROLES);

  const [t, staff] = await Promise.all([
    getTranslations("staff"),
    prisma.staff.findMany({
      where: { establishmentId: profile.establishmentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        position: true,
        phone: true,
        email: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("count", { count: staff.length })}
        </p>
      </section>
      <StaffManager staff={staff} canManage={true} />
    </div>
  );
}
