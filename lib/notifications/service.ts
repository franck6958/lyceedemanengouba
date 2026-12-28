import "server-only";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "./email";
import { sendSms } from "./sms";
import { pushEnabled, sendPush } from "./push";
import type {
  NotificationLocale,
  NotificationContent,
  NotificationFile,
} from "./templates";
import type { NotificationEvent, Prisma } from "@/lib/generated/prisma/client";
import { toLocale } from "@/i18n/routing";

/**
 * A phone alert first shows a line or two, so it skips the greeting and the
 * signature that suit an e-mail. Texts without a signature are kept whole.
 */
function pushText(body: string): string {
  const paragraphs = body.split("\n\n");
  return paragraphs.length > 2 && paragraphs.at(-1)!.startsWith("— ")
    ? paragraphs.slice(1, -1).join("\n\n")
    : body;
}

/** Best-effort web-push to every device registered by the matching accounts.
 *  `url` is the page opened by a tap. */
export async function pushToUsers(
  where: Prisma.UserWhereInput,
  payload: { title: string; body: string; url?: string }
): Promise<void> {
  if (!pushEnabled()) return;
  try {
    const subs = await prisma.pushSubscription.findMany({
      where: { user: where },
    });
    await Promise.all(
      subs.map(async (s) => {
        const res = await sendPush(
          { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth },
          payload
        );
        if (!res.ok && res.gone) {
          await prisma.pushSubscription
            .delete({ where: { id: s.id } })
            .catch(() => {});
        }
      })
    );
  } catch (error) {
    console.error("push_notification_failed", error);
  }
}

async function pushToGuardian(
  guardianId: string,
  content: NotificationContent,
  url?: string
): Promise<void> {
  await pushToUsers(
    { guardianId },
    { title: content.subject, body: pushText(content.body), url }
  );
}

async function resolveGuardianLocale(
  guardianId: string
): Promise<NotificationLocale> {
  const user = await prisma.user.findFirst({
    where: { guardianId },
    select: { preferredLocale: true },
  });
  return toLocale(user?.preferredLocale);
}

async function dispatchOne(params: {
  establishmentId: string;
  event: NotificationEvent;
  studentId?: string | null;
  guardianId?: string | null;
  channel: "email" | "sms";
  to: string;
  content: NotificationContent;
  file?: () => Promise<NotificationFile>;
}) {
  try {
    const record = await prisma.notification.create({
      data: {
        establishmentId: params.establishmentId,
        event: params.event,
        channel: params.channel,
        studentId: params.studentId ?? null,
        guardianId: params.guardianId ?? null,
        recipientEmail: params.channel === "email" ? params.to : null,
        recipientPhone: params.channel === "sms" ? params.to : null,
        subject: params.content.subject,
        body: params.content.body,
      },
    });

    const result =
      params.channel === "email"
        ? await sendEmail({
            to: params.to,
            subject: params.content.subject,
            body: params.content.body,
            file: await params.file?.(),
          })
        : await sendSms({ to: params.to, body: params.content.body });

    await prisma.notification.update({
      where: { id: record.id },
      data: result.ok
        ? { status: "sent", sentAt: new Date() }
        : { status: "failed", error: result.error.slice(0, 500) },
    });
  } catch (error) {
    // Notification delivery must never break the caller's mutation.
    console.error("notification_dispatch_failed", error);
  }
}

/**
 * Sends a notification to every guardian linked to any of the given
 * students (deduplicated — a guardian with several children in scope is
 * notified once per available channel), on every channel they have contact
 * info for (email and/or SMS). `attachment` is only made when an e-mail
 * leaves, and once for all of them.
 */
export async function notifyGuardiansOfStudents(
  establishmentId: string,
  studentIds: string[],
  event: NotificationEvent,
  build: (locale: NotificationLocale) => NotificationContent,
  studentId?: string | null,
  options: {
    pushOnly?: boolean;
    inBell?: boolean;
    /** Too frequent to be worth a paid message each time. */
    noSms?: boolean;
    url?: string;
    attachment?: () => Promise<NotificationFile>;
  } = {}
): Promise<void> {
  if (studentIds.length === 0) return;

  const links = await prisma.studentGuardian.findMany({
    where: { studentId: { in: studentIds } },
    include: { guardian: true },
  });

  const { attachment } = options;
  let made: Promise<NotificationFile> | undefined;
  const file = attachment && (() => (made ??= attachment()));

  const guardians = new Map(links.map((l) => [l.guardianId, l.guardian]));

  await Promise.all(
    Array.from(guardians.entries()).map(async ([guardianId, guardian]) => {
      const locale = await resolveGuardianLocale(guardianId);
      const content = build(locale);
      const tasks: Promise<void>[] = [
        pushToGuardian(guardianId, content, options.url),
      ];
      // "inBell" callers have already written the bell's entry, and
      // announcements reach the bell on their own.
      if (
        !options.pushOnly &&
        !options.inBell &&
        event !== "announcement_published"
      ) {
        tasks.push(
          prisma.notification
            .create({
              data: {
                establishmentId,
                event,
                channel: "app",
                studentId: studentId ?? null,
                guardianId,
                subject: content.subject,
                body: content.body,
                status: "sent",
                sentAt: new Date(),
              },
            })
            .then(() => {})
            .catch((error) => console.error("notification_dispatch_failed", error))
        );
      }
      if (guardian.email && !options.pushOnly) {
        tasks.push(
          dispatchOne({
            establishmentId,
            event,
            studentId,
            guardianId,
            channel: "email",
            to: guardian.email,
            content,
            file,
          })
        );
      }
      if (guardian.phone && !options.pushOnly && !options.noSms) {
        tasks.push(
          dispatchOne({
            establishmentId,
            event,
            studentId,
            guardianId,
            channel: "sms",
            to: guardian.phone,
            content,
          })
        );
      }
      await Promise.all(tasks);
    })
  );
}

/** Convenience wrapper for a single student. */
export async function notifyStudentGuardians(
  establishmentId: string,
  studentId: string,
  event: NotificationEvent,
  build: (locale: NotificationLocale) => NotificationContent,
  options: {
    pushOnly?: boolean;
    inBell?: boolean;
    noSms?: boolean;
    url?: string;
  } = {}
): Promise<void> {
  await notifyGuardiansOfStudents(
    establishmentId,
    [studentId],
    event,
    build,
    studentId,
    options
  );
}
