import { getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { EstablishmentForm } from "./establishment-form";
import { HolidaysManager } from "./holidays-manager";
import { SchoolYears } from "./school-years";
import { SectionsManager } from "./sections-manager";

export default async function EstablishmentSettingsPage() {
  const profile = await requireRole(...ADMIN_ROLES);
  const t = await getTranslations("settings.establishment");

  const [establishment, schoolYears, sections] = await Promise.all([
    prisma.establishment.findUnique({
      where: { id: profile.establishmentId },
    }),
    prisma.schoolYear.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { startDate: "desc" },
    }),
    prisma.section.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { code: "asc" },
    }),
  ]);

  // Holidays of past years are of no use here any more.
  const currentYear = schoolYears.find((y) => y.isCurrent);
  const holidays = await prisma.holiday.findMany({
    where: {
      establishmentId: profile.establishmentId,
      ...(currentYear && { endDate: { gte: currentYear.startDate } }),
    },
    orderBy: [{ startDate: "asc" }, { endDate: "asc" }],
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <EstablishmentForm
            defaultValues={{
              name: establishment?.name ?? "",
              address: establishment?.address ?? "",
              phone: establishment?.phone ?? "",
              email: establishment?.email ?? "",
              bulletinHeader: establishment?.bulletinHeader ?? "",
              bulletinFooter: establishment?.bulletinFooter ?? "",
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-6">
          <SchoolYears schoolYears={schoolYears} />
          <Separator />
          <HolidaysManager
            holidays={holidays.map((h) => ({
              id: h.id,
              name: h.name,
              start: formatDate(h.startDate),
              end: formatDate(h.endDate),
            }))}
          />
          <Separator />
          <SectionsManager sections={sections} />
        </CardContent>
      </Card>
    </div>
  );
}
