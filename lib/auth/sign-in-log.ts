import "server-only";
import { getTranslations } from "next-intl/server";
import { toLocale } from "@/i18n/routing";
import type { User } from "@/lib/generated/prisma/client";
import { pushToUsers } from "@/lib/notifications/service";
import { prisma } from "@/lib/prisma";
import { COUNCIL_ROLES, FINANCE_ROLES } from "@/lib/roles";

/** Wrong passwords from one connection before it has to wait. High: a school,
 *  or the customers of a mobile operator, may share a single address. */
const MAX_FAILURES = 100;
const WINDOW_MINUTES = 15;

const entityType = "user_account";
type Known = Pick<User, "id" | "establishmentId">;

/** True once this connection has given too many wrong passwords, whatever the
 *  accounts: locking each account does not stop one password tried on all. */
export async function hasFailedTooMuch(source: string | null): Promise<boolean> {
  if (!source) return false;
  const failures = await prisma.auditLog.count({
    where: {
      entityType,
      action: "sign_in_failed",
      createdAt: { gt: new Date(Date.now() - WINDOW_MINUTES * 60_000) },
      metadata: { path: ["source"], equals: source },
    },
  });
  return failures >= MAX_FAILURES;
}

/** `source` is a keyed hash: entries can be compared, no address is kept. */
const details = (source: string | null) => (source ? { source } : {});

/** Never throws: the journal must not keep anyone out. */
export async function logSignIn(
  account: Known,
  source: string | null,
  via: "password" | "google",
  step?: "phone" | "recovery"
) {
  await prisma.auditLog
    .create({
      data: {
        establishmentId: account.establishmentId,
        actorUserId: account.id,
        action: "signed_in",
        entityType,
        entityId: account.id,
        metadata: { via, ...(step && { step }), ...details(source) },
      },
    })
    .catch((error) => console.error("[sign-in] not in the journal", error));
}

/** A wrong password, or no such account: nothing of what was typed is kept. */
export async function logFailure(account: Known | null, source: string | null) {
  try {
    const establishmentId =
      account?.establishmentId ??
      (await prisma.establishment.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      }))?.id;
    if (!establishmentId) return;
    await prisma.auditLog.create({
      data: {
        establishmentId,
        action: "sign_in_failed",
        entityType,
        entityId: account?.id,
        metadata: details(source),
      },
    });
  } catch (error) {
    console.error("[sign-in] not in the journal", error);
  }
}

/** The last try allowed was wrong. The super administrators are told when the
 *  account gives access to the whole school. */
export async function logLock(account: User, source: string | null) {
  try {
    await prisma.auditLog.create({
      data: {
        establishmentId: account.establishmentId,
        action: "account_locked",
        entityType,
        entityId: account.id,
        metadata: details(source),
      },
    });
    if (![...COUNCIL_ROLES, ...FINANCE_ROLES].includes(account.role)) return;
    const admins = await prisma.user.findMany({
      where: { establishmentId: account.establishmentId, role: "super_admin", disabledAt: null },
      select: { id: true, preferredLocale: true },
    });
    await Promise.all(
      admins.map(async (admin) => {
        const locale = toLocale(admin.preferredLocale);
        const t = await getTranslations({ locale, namespace: "auth.lockAlert" });
        await pushToUsers(
          { id: admin.id },
          {
            title: t("title"),
            body: t("body", { account: account.email ?? account.id }),
            url: `/${locale}/settings/audit?entity=${entityType}`,
          }
        );
      })
    );
  } catch (error) {
    console.error("[sign-in] lock not told", error);
  }
}
