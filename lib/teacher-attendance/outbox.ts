import "server-only";
import { pushToUsers } from "@/lib/notifications/service";
import { sendSms } from "@/lib/notifications/sms";
import type { NotificationEvent, Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { Locale, Text } from "./messages";
import { toLocale } from "@/i18n/routing";

/*
 * Messages are written in the same transaction as what they are about, then
 * sent once it is over: none is lost, and none speaks of something undone.
 */

type Tx = Prisma.TransactionClient;
type Reader = { id: string; preferredLocale: string };

export const localeOf = (r: { preferredLocale: string } | null): Locale =>
  toLocale(r?.preferredLocale);

/** In the application of each reader; pushed to their devices afterwards. */
export async function writeToUsers(
  tx: Tx,
  p: {
    establishmentId: string;
    event: NotificationEvent;
    users: Reader[];
    href: string;
    sessionId?: string;
    text: (locale: Locale) => Text;
    now: Date;
  }
): Promise<string[]> {
  if (p.users.length === 0) return [];
  const rows = await tx.notification.createManyAndReturn({
    data: p.users.map((u) => {
      const { subject, body } = p.text(localeOf(u));
      return {
        establishmentId: p.establishmentId,
        event: p.event,
        channel: "app" as const,
        userId: u.id,
        href: p.href,
        sessionId: p.sessionId,
        subject,
        body,
        status: "sent" as const,
        sentAt: p.now,
        createdAt: p.now,
      };
    }),
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export async function writeSms(
  tx: Tx,
  p: {
    establishmentId: string;
    event: NotificationEvent;
    phone: string;
    sessionId?: string;
    text: Text;
    now: Date;
  }
): Promise<string[]> {
  if (!p.text.sms) return [];
  const row = await tx.notification.create({
    data: {
      establishmentId: p.establishmentId,
      event: p.event,
      channel: "sms",
      recipientPhone: p.phone,
      sessionId: p.sessionId,
      subject: p.text.subject,
      body: p.text.sms,
      createdAt: p.now,
    },
    select: { id: true },
  });
  return [row.id];
}

/** Sends what was written. Never throws: the change itself is already made. */
export async function deliver(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    const rows = await prisma.notification.findMany({
      where: { id: { in: ids } },
    });
    await Promise.all(
      rows.map(async (n) => {
        if (n.channel === "app") {
          if (!n.userId) return;
          await pushToUsers(
            { id: n.userId },
            { title: n.subject ?? "", body: n.body, url: n.href ?? undefined }
          );
          return;
        }
        // Taken by one sender only, whoever else finds it waiting.
        const { count } = await prisma.notification.updateMany({
          where: { id: n.id, status: "pending", sentAt: null },
          data: { sentAt: new Date() },
        });
        if (count === 0 || !n.recipientPhone) return;
        const result = await sendSms({ to: n.recipientPhone, body: n.body });
        await prisma.notification.update({
          where: { id: n.id },
          data: result.ok
            ? { status: "sent" }
            : { status: "failed", sentAt: null, error: result.error.slice(0, 500) },
        });
      })
    );
  } catch (error) {
    console.error("teacher_attendance_delivery_failed", error);
  }
}

/** Texts written but never sent, the server having stopped in between. */
export async function getForgotten(establishmentId: string, now: Date) {
  const rows = await prisma.notification.findMany({
    where: {
      establishmentId,
      channel: "sms",
      status: "pending",
      sentAt: null,
      event: {
        in: [
          "teacher_absence_notice",
          "teacher_absence_reminder",
          "teacher_absence_update",
          "teacher_excuse_answered",
        ],
      },
      createdAt: {
        gte: new Date(now.getTime() - 12 * 3_600_000),
        lte: new Date(now.getTime() - 2 * 60_000),
      },
    },
    select: { id: true },
    take: 50,
  });
  return rows.map((r) => r.id);
}
