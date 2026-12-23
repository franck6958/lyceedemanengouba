import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { AuditControls } from "./audit-controls";

const PAGE_SIZE = 50;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; entity?: string; action?: string }>;
}) {
  const profile = await requireRole(...ADMIN_ROLES);
  const sp = await searchParams;
  const t = await getTranslations("audit");
  const locale = await getLocale();

  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const entity = sp.entity && sp.entity !== "all" ? sp.entity : undefined;
  const action = sp.action && sp.action !== "all" ? sp.action : undefined;

  const where = {
    establishmentId: profile.establishmentId,
    ...(entity ? { entityType: entity } : {}),
    ...(action ? { action } : {}),
  };

  const [entityRows, actionRows, total, logs] = await Promise.all([
    prisma.auditLog.findMany({
      where: { establishmentId: profile.establishmentId },
      distinct: ["entityType"],
      select: { entityType: true },
      orderBy: { entityType: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { establishmentId: profile.establishmentId },
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: { actor: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const dtf = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  const metaSummary = (m: unknown): string => {
    if (!m || typeof m !== "object") return "";
    return Object.entries(m as Record<string, unknown>)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <AuditControls
        entityTypes={entityRows.map((e) => e.entityType)}
        actions={actionRows.map((a) => a.action)}
        entity={entity ?? "all"}
        action={action ?? "all"}
        page={page}
        totalPages={totalPages}
      />

      <Card>
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("date")}</TableHead>
                <TableHead>{t("actor")}</TableHead>
                <TableHead>{t("action")}</TableHead>
                <TableHead>{t("entity")}</TableHead>
                <TableHead>{t("details")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    {t("empty")}
                  </TableCell>
                </TableRow>
              )}
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {dtf.format(l.createdAt)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {l.actor?.email ?? t("system")}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{l.action}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {l.entityType}
                    {l.entityId ? ` · ${l.entityId.slice(0, 8)}` : ""}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {metaSummary(l.metadata)}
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
