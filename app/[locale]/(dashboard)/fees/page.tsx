import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { computeStudentBalance } from "@/lib/fees";
import { FeeScheduleManager } from "./fee-schedule-manager";

export default async function FeesPage() {
  const profile = await requireRole(
    "super_admin",
    "direction",
    "secretariat"
  );

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  if (!currentYear) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Définissez une année scolaire courante dans Administration &gt;
          Établissement.
        </CardContent>
      </Card>
    );
  }

  const [classes, schedules, students] = await Promise.all([
    prisma.class.findMany({
      where: { schoolYearId: currentYear.id },
      orderBy: { name: "asc" },
    }),
    prisma.feeSchedule.findMany({
      where: { schoolYearId: currentYear.id },
      orderBy: { category: "asc" },
    }),
    prisma.student.findMany({
      where: { establishmentId: profile.establishmentId },
      orderBy: { lastName: "asc" },
    }),
  ]);

  const balances = await Promise.all(
    students.map(async (s) => ({
      student: s,
      ...(await computeStudentBalance(s.id, currentYear.id)),
    }))
  );

  return (
    <div className="flex flex-col gap-6">
      {ADMIN_ROLES.includes(profile.role) && (
        <Card>
          <CardHeader>
            <CardTitle>Scolarité & Paiements</CardTitle>
          </CardHeader>
          <CardContent>
            <FeeScheduleManager
              schedules={schedules}
              classes={classes}
              schoolYearId={currentYear.id}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Situation des élèves</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Élève</TableHead>
                <TableHead>Dû</TableHead>
                <TableHead>Versé</TableHead>
                <TableHead>Solde</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {balances.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground"
                  >
                    Aucun élève.
                  </TableCell>
                </TableRow>
              )}
              {balances.map((b) => (
                <TableRow key={b.student.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/students/${b.student.id}`}
                      className="hover:underline"
                    >
                      {b.student.lastName} {b.student.firstName}
                    </Link>
                  </TableCell>
                  <TableCell>{b.totalDue.toLocaleString("fr-FR")} FCFA</TableCell>
                  <TableCell>{b.totalPaid.toLocaleString("fr-FR")} FCFA</TableCell>
                  <TableCell
                    className={b.balance > 0 ? "text-destructive font-medium" : ""}
                  >
                    {b.balance.toLocaleString("fr-FR")} FCFA
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
