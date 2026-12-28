import "server-only";
import { getTranslations } from "next-intl/server";
import { sendAccountMail } from "@/lib/auth/account-mail";
import { ADMIN_ROLES } from "@/lib/auth/session";
import type { UserRole } from "@/lib/generated/prisma/client";
import { pushToUsers } from "@/lib/notifications/service";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/school";
import { toLocale } from "@/i18n/routing";

/** Beyond this many requests in an hour, the direction gets no more mail: the
 *  bell and the menu still count them, and the sending quota is kept. */
const MAX_ALERTS_PER_HOUR = 20;

/** Tells those who can accept it that a new account request is waiting. Never
 *  throws: the request is already saved. */
export async function alertNewRequest(request: {
  establishmentId: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}): Promise<void> {
  try {
    const { establishmentId, role } = request;
    const [recent, users] = await Promise.all([
      prisma.accountRequest.count({
        where: {
          establishmentId,
          createdAt: { gt: new Date(Date.now() - 3_600_000) },
        },
      }),
      prisma.user.findMany({
        where: {
          establishmentId,
          // Accounts of the direction can only be accepted by a super_admin.
          role: { in: role === "direction" ? ["super_admin"] : ADMIN_ROLES },
        },
        select: { id: true, email: true, preferredLocale: true },
      }),
    ]);
    if (recent > MAX_ALERTS_PER_HOUR) return;

    await Promise.all(
      users.map(async (user) => {
        const locale = toLocale(user.preferredLocale);
        const [t, tRoles] = await Promise.all([
          getTranslations({ locale, namespace: "settings.users.requests.alert" }),
          getTranslations({ locale, namespace: "roles" }),
        ]);
        const path = `/${locale}/settings/users`;
        const url = SITE_URL + path;
        const name = `${request.firstName} ${request.lastName}`.replace(/\s+/g, " ");
        const subject = t("subject", { name });
        const summary = t("summary", { name, role: tRoles(role) });
        const [sent] = await Promise.all([
          user.email === null
            ? { ok: true as const }
            : sendAccountMail({
                to: user.email,
                subject,
                title: t("title"),
                action: { label: t("action"), url },
                body: t("body", {
                  summary,
                  email: request.email,
                  phone: request.phone,
                  url,
                }),
              }),
          pushToUsers({ id: user.id }, { title: t("title"), body: summary, url: path }),
        ]);
        if (!sent.ok) console.error("Request alert not e-mailed:", sent.error);
      })
    );
  } catch (error) {
    console.error("Request alert not sent:", error);
  }
}
