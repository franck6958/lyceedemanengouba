import { getLocale, getTranslations } from "next-intl/server";
import { initialsOf, RowTile } from "@/components/row-tile";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PAGE_SIZE } from "@/lib/page-size";
import { prisma } from "@/lib/prisma";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { AuditControls } from "./audit-controls";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; entity?: string; action?: string }>;
}) {
  const profile = await requireRole(...ADMIN_ROLES);
  const sp = await searchParams;
  const t = await getTranslations("audit");
  const locale = await getLocale();

  const asked = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const entity = sp.entity && sp.entity !== "all" ? sp.entity : undefined;
  const action = sp.action && sp.action !== "all" ? sp.action : undefined;

  const where = {
    establishmentId: profile.establishmentId,
    ...(entity ? { entityType: entity } : {}),
    ...(action ? { action } : {}),
  };

  // A bookmarked page may be past the end by now: show the last one instead.
  const total = await prisma.auditLog.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / PAGE_SIZE)));

  const [entityRows, actionRows, logs] = await Promise.all([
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
    prisma.auditLog.findMany({
      where,
      select: {
        id: true,
        createdAt: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        actorLabel: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const dtf = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
    // The server runs on another time zone.
    timeZone: "Africa/Douala",
  });

  const metaSummary = (m: unknown): string => {
    if (!m || typeof m !== "object") return "";
    return Object.entries(m as Record<string, unknown>)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </section>

      <AuditControls
        entityTypes={entityRows.map((e) => e.entityType)}
        actions={actionRows.map((a) => a.action)}
        entity={entity ?? "all"}
        action={action ?? "all"}
        page={page}
        total={total}
      >
        <Table className="md:table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40 max-lg:w-32 max-md:hidden">{t("date")}</TableHead>
              <TableHead className="max-md:rounded-[0.875rem]">
                {t("actor")}
              </TableHead>
              <TableHead className="w-36 max-lg:w-32 max-md:hidden">{t("action")}</TableHead>
              <TableHead className="max-md:hidden">{t("entity")}</TableHead>
              <TableHead className="max-md:hidden">{t("details")}</TableHead>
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
                <TableCell className="text-xs whitespace-normal text-muted-foreground max-md:hidden">
                  {dtf.format(l.createdAt)}
                </TableCell>
                <TableCell className="text-sm wrap-anywhere whitespace-normal">
                  <span className="flex items-center gap-3 font-semibold">
                    <RowTile
                      tone={l.actorLabel ? "blue" : "slate"}
                      className="size-9 rounded-xl text-xs max-lg:hidden"
                    >
                      {initialsOf(l.actorLabel ?? t("system"))}
                    </RowTile>
                    <span className="min-w-0">{l.actorLabel ?? t("system")}</span>
                  </span>
                  {/* On a phone, the other columns fold under the author. */}
                  <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground md:hidden">
                    <Badge variant="secondary">{l.action}</Badge>
                    {l.entityType} · {dtf.format(l.createdAt)}
                  </span>
                </TableCell>
                <TableCell className="max-md:hidden">
                  <Badge className="shrink wrap-anywhere whitespace-normal">{l.action}</Badge>
                </TableCell>
                <TableCell className="text-sm wrap-anywhere whitespace-normal max-md:hidden">
                  {l.entityType}
                  {l.entityId ? ` · ${l.entityId.slice(0, 8)}` : ""}
                </TableCell>
                <TableCell className="max-w-xs truncate text-xs text-muted-foreground max-md:hidden">
                  {metaSummary(l.metadata)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AuditControls>
    </div>
  );
}
