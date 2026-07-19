import { getTranslations } from "next-intl/server";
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
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { resolvePortalContext } from "@/lib/portal";
import { computeStudentBalance } from "@/lib/fees";
import { formatDate } from "@/lib/format";
import { PortalHeader } from "@/components/portal-header";
import { PortalEmpty } from "@/components/portal-empty";

const money = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;

export default async function MyFeesPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>;
}) {
  const profile = await requireRole("eleve", "parent");
  const { child } = await searchParams;
  const t = await getTranslations("portal");
  const { students, active } = await resolvePortalContext(profile, child);

  if (!active) return <PortalEmpty message={t("noChildren")} />;

  const header = (
    <PortalHeader title={t("fees.title")} students={students} active={active} />
  );

  const currentYear = await prisma.schoolYear.findFirst({
    where: { establishmentId: profile.establishmentId, isCurrent: true },
  });

  if (!currentYear) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <PortalEmpty message={t("noYear")} />
      </div>
    );
  }

  const { totalDue, totalPaid, balance, schedules, payments } =
    await computeStudentBalance(active.id, currentYear.id);

  return (
    <div className="flex flex-col gap-6">
      {header}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="py-5">
            <p className="text-sm text-muted-foreground">{t("fees.totalDue")}</p>
            <p className="mt-1 text-xl font-semibold">{money(totalDue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <p className="text-sm text-muted-foreground">{t("fees.totalPaid")}</p>
            <p className="mt-1 text-xl font-semibold">{money(totalPaid)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <p className="text-sm text-muted-foreground">{t("fees.balance")}</p>
            <p
              className={`mt-1 text-xl font-semibold ${
                balance > 0 ? "text-destructive" : "text-foreground"
              }`}
            >
              {money(balance)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("fees.schedules")}</CardTitle>
        </CardHeader>
        <CardContent>
          {schedules.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("fees.noSchedules")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("fees.category")}</TableHead>
                  <TableHead>{t("fees.amount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.category}</TableCell>
                    <TableCell>{money(s.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("fees.payments")}</CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("fees.noPayments")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("fees.date")}</TableHead>
                  <TableHead>{t("fees.amount")}</TableHead>
                  <TableHead>{t("fees.method")}</TableHead>
                  <TableHead>{t("fees.receipt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDate(p.paidAt)}</TableCell>
                    <TableCell>{money(p.amount)}</TableCell>
                    <TableCell>
                      {p.method === "mobile_money"
                        ? t("fees.mobile_money")
                        : t("fees.cash")}
                    </TableCell>
                    <TableCell>{p.receiptNumber}</TableCell>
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
