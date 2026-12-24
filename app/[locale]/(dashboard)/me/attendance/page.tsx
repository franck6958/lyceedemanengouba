import { getFormatter, getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { getAbsenceHours, resolvePortalContext } from "@/lib/portal";
import { formatDate } from "@/lib/format";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";

export default async function MyAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const [t, format] = await Promise.all([
    getTranslations("portal"),
    getFormatter(),
  ]);
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const [absences, sanctions, hours] = await Promise.all([
    prisma.absence.findMany({
      where: { studentId: active.id },
      orderBy: { date: "desc" },
    }),
    prisma.sanction.findMany({
      where: { studentId: active.id },
      orderBy: { date: "desc" },
    }),
    getAbsenceHours(active.id),
  ]);
  const formatHours = (value: number | null) =>
    value === null ? "—" : `${format.number(value)} h`;

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader
        title={t("attendance.title")}
        students={students}
        active={active}
      />

      {hours.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("attendance.hours")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attendance.term")}</TableHead>
                  <TableHead>{t("attendance.hoursTotal")}</TableHead>
                  <TableHead>{t("attendance.hoursUnjustified")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {hours.map((h) => (
                  <TableRow key={h.termId}>
                    <TableCell>{h.term}</TableCell>
                    <TableCell className="font-semibold">
                      {formatHours(h.total)}
                    </TableCell>
                    <TableCell>{formatHours(h.unjustified)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("attendance.absences")}</CardTitle>
        </CardHeader>
        <CardContent>
          {absences.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("attendance.noAbsences")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attendance.date")}</TableHead>
                  <TableHead>{t("attendance.status")}</TableHead>
                  <TableHead>{t("attendance.reason")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {absences.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{formatDate(a.date)}</TableCell>
                    <TableCell>
                      <Badge variant={a.justified ? "secondary" : "destructive"}>
                        {a.justified
                          ? t("attendance.justified")
                          : t("attendance.unjustified")}
                      </Badge>
                    </TableCell>
                    <TableCell>{a.justification ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("attendance.sanctions")}</CardTitle>
        </CardHeader>
        <CardContent>
          {sanctions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("attendance.noSanctions")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attendance.date")}</TableHead>
                  <TableHead>{t("attendance.type")}</TableHead>
                  <TableHead>{t("attendance.reason")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sanctions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{formatDate(s.date)}</TableCell>
                    <TableCell>{s.type}</TableCell>
                    <TableCell>{s.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
