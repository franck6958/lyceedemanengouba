import { getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole, INTERNAL_ROLES } from "@/lib/auth/session";
import { TimetablePicker } from "./timetable-picker";

export default async function TimetablePage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const t = await getTranslations("timetable");

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  const [classes, staff] = await Promise.all([
    currentYear
      ? prisma.class.findMany({
          where: { schoolYearId: currentYear.id },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    prisma.staff.findMany({
      where: { establishmentId: profile.establishmentId },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { lastName: "asc" },
    }),
  ]);

  const teachers = staff.map((s) => ({
    id: s.id,
    name: `${s.lastName} ${s.firstName}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("consult")}</CardTitle>
        </CardHeader>
        <CardContent>
          <TimetablePicker classes={classes} teachers={teachers} />
        </CardContent>
      </Card>
    </div>
  );
}
