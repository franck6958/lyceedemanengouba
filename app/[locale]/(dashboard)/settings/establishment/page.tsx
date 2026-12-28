import { getLocale, getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { schoolToday } from "@/lib/attendance";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { holidayName } from "@/lib/holidays";
import { getPublicHolidays } from "@/lib/public-holidays";
import { EstablishmentForm } from "./establishment-form";
import { HolidaysManager } from "./holidays-manager";
import { SchoolYears } from "./school-years";
import { canReceiveSeal } from "@/lib/seal-rules";
import { pngUrl } from "@/lib/signatures";
import { nameSelect, userDisplayName } from "@/lib/user-name";
import { getStamps } from "@/lib/school-stamps";
import { SectionsManager } from "./sections-manager";
import { StampsManager } from "./stamps-manager";

export default async function EstablishmentSettingsPage() {
  const profile = await requireRole(...ADMIN_ROLES);
  const t = await getTranslations("settings.establishment");
  const tStamps = await getTranslations("settings.stamps");
  const tRoles = await getTranslations("roles");
  const tSign = await getTranslations("signatures");
  const locale = await getLocale();
  // Holidays are recorded in both languages whatever the reader's own.
  const [tFr, tEn] = await Promise.all([
    getTranslations({ locale: "fr", namespace: "holidays.public" }),
    getTranslations({ locale: "en", namespace: "holidays.public" }),
  ]);

  const [establishment, schoolYears, sections, stamps, principalStamps, accounts] = await Promise.all([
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
    getStamps(profile.establishmentId),
    prisma.principalStamp.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: { establishmentId: profile.establishmentId },
      select: {
        id: true,
        role: true,
        disabledAt: true,
        sealGrant: { select: { userId: true } },
        ...nameSelect,
        staff: {
          select: {
            firstName: true,
            lastName: true,
            position: true,
            mainClasses: {
              where: { schoolYear: { isCurrent: true } },
              select: { name: true },
              orderBy: { name: "asc" },
            },
          },
        },
      },
    }),
  ]);
  const people = accounts
    // A closed account keeps its line while it still has the seal.
    .filter((u) => canReceiveSeal(u.role) && (!u.disabledAt || u.sealGrant))
    .map((u) => {
      const classes = u.staff?.mainClasses.map((c) => c.name) ?? [];
      return {
        id: u.id,
        name: userDisplayName(u),
        duty:
          u.role !== "enseignant"
            ? u.staff?.position.trim() || tRoles(u.role)
            : classes.length > 0
              ? tSign("mainTeacher")
              : tRoles("enseignant"),
        classes: u.role === "enseignant" ? classes : [],
        granted: u.sealGrant !== null,
      };
    })
    // Main teachers first among teachers: they are the ones who need it.
    .sort(
      (a, b) =>
        Number(b.classes.length > 0) - Number(a.classes.length > 0) ||
        a.name.localeCompare(b.name, locale)
    );

  // Holidays of past years are of no use here any more.
  const currentYear = schoolYears.find((y) => y.isCurrent);
  const holidayRows = await prisma.holiday.findMany({
    where: {
      establishmentId: profile.establishmentId,
      ...(currentYear && { endDate: { gte: currentYear.startDate } }),
    },
    orderBy: [{ startDate: "asc" }, { endDate: "asc" }],
  });
  const holidays = holidayRows.map((h) => ({
    id: h.id,
    name: holidayName(h, locale),
    nameFr: h.name,
    nameEn: h.nameEn ?? "",
    start: formatDate(h.startDate),
    end: formatDate(h.endDate),
  }));
  // A public holiday inside the school holidays needs no line of its own.
  const publicHolidays = currentYear
    ? getPublicHolidays(
        formatDate(currentYear.startDate),
        formatDate(currentYear.endDate)
      ).filter((p) => {
        // An estimated feast may have been added a day or two away.
        const margin = p.estimated ? 3 * 24 * 60 * 60 * 1000 : 0;
        const time = Date.parse(p.date);
        return !holidays.some(
          (h) =>
            Date.parse(h.start) - margin <= time &&
            time <= Date.parse(h.end) + margin
        );
      })
    : [];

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

      <Card id="stamps" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>{tStamps("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <StampsManager
            images={{
              signature: pngUrl(stamps.signature),
              seal: pngUrl(stamps.seal),
            }}
            others={principalStamps.map((s) => ({
              id: s.id,
              name: s.name,
              image: pngUrl(Buffer.from(s.data))!,
              onReportCards: s.onReportCards,
              onCertificates: s.onCertificates,
              onHonourRolls: s.onHonourRolls,
              onSchoolCards: s.onSchoolCards,
            }))}
            people={people}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-6">
          <SchoolYears schoolYears={schoolYears} />
          <Separator />
          <HolidaysManager
            today={schoolToday()}
            holidays={holidays}
            publicHolidays={publicHolidays.map((h) => ({
              ...h,
              nameFr: tFr(h.key),
              nameEn: tEn(h.key),
            }))}
          />
          <Separator />
          <SectionsManager sections={sections} />
        </CardContent>
      </Card>
    </div>
  );
}
