import "server-only";
import { prisma } from "@/lib/prisma";
import { getPendingExcuses } from "@/lib/absence-excuses";
import type { SessionProfile } from "@/lib/auth/session";
import { ADMIN_ROLES, COUNCIL_ROLES, INTERNAL_ROLES } from "@/lib/roles";
import {
  isUnread,
  messagePreview,
} from "@/lib/messaging";
import { nameSelect, userDisplayName } from "@/lib/user-name";
import type { NotificationEvent } from "@/lib/generated/prisma/client";
import { getAnnouncementAudience } from "@/lib/portal";
import type { Feed, FeedItem } from "./feed-types";
import { getInbox, getUnreadCount } from "./inbox";
import { mainText } from "./text";

const MAX_ITEMS = 12;
const MAX_THREADS = 30;
const EXCERPT = 160;

const NONE: Feed = { unread: 0, items: [] };

/** Everything the bell shows to one person, whatever their role. */
export async function getFeed(profile: SessionProfile): Promise<Feed> {
  const user = await prisma.user.findUnique({
    where: { id: profile.id },
    select: { notificationsSeenAt: true },
  });
  if (!user) return NONE;
  const seenAt = user.notificationsSeenAt;

  const parts = await Promise.all([
    messageFeed(profile),
    announcementFeed(profile, seenAt),
    ADMIN_ROLES.includes(profile.role) ? requestFeed(profile, seenAt) : NONE,
    profile.role === "enseignant" ? alertFeed(profile, seenAt) : NONE,
    profile.role === "enseignant" ? answeredFeed(profile, seenAt) : NONE,
    profile.role === "censeur" ? correctionFeed(profile, seenAt) : NONE,
    COUNCIL_ROLES.includes(profile.role) ? excuseFeed(profile, seenAt) : NONE,
    INTERNAL_ROLES.includes(profile.role) ? staffFeed(profile, seenAt) : NONE,
    profile.role === "intendant" ? bursarFeed(profile, seenAt) : NONE,
    profile.role === "parent" ? familyFeed(profile) : NONE,
    profile.role === "eleve" ? resultFeed(profile, seenAt) : NONE,
  ]);
  return {
    unread: parts.reduce((sum, part) => sum + part.unread, 0),
    items: parts
      .flatMap((part) => part.items)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, MAX_ITEMS),
  };
}

async function messageFeed(profile: SessionProfile): Promise<Feed> {
  const threads = await prisma.threadParticipant.findMany({
    where: { userId: profile.id },
    orderBy: { thread: { lastMessageAt: "desc" } },
    take: MAX_THREADS,
    select: {
      threadId: true,
      lastReadAt: true,
      thread: {
        select: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              body: true,
              createdAt: true,
              authorId: true,
              author: { select: nameSelect },
              attachments: { select: { name: true }, take: 1 },
            },
          },
        },
      },
    },
  });
  const items = threads.flatMap(({ threadId, lastReadAt, thread }): FeedItem[] => {
    const last = thread.messages[0];
    if (!last || last.authorId === profile.id) return [];
    return [
      {
        key: `message:${last.id}`,
        kind: "message",
        title: userDisplayName(last.author),
        text: messagePreview(last).slice(0, EXCERPT),
        at: last.createdAt.toISOString(),
        href: `/messages/${threadId}`,
        unread: isUnread(profile, last, lastReadAt),
      },
    ];
  });
  return { unread: items.filter((i) => i.unread).length, items };
}

async function announcementFeed(
  profile: SessionProfile,
  seenAt: Date
): Promise<Feed> {
  const audience = await getAnnouncementAudience(profile);
  // Accounts without a staff record sign nothing: the audit log tells which
  // announcements are their own.
  const own =
    profile.staffId || profile.role === "eleve" || profile.role === "parent"
      ? []
      : await prisma.auditLog.findMany({
          where: {
            actorUserId: profile.id,
            action: "create",
            entityType: "announcement",
          },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: { entityId: true },
        });
  const where = {
    AND: [
      audience,
      { id: { notIn: own.flatMap((log) => log.entityId ?? []) } },
      // A plain "not" would also drop the unsigned ones.
      profile.staffId
        ? { OR: [{ authorId: null }, { authorId: { not: profile.staffId } }] }
        : {},
    ],
  };
  const [unread, rows] = await Promise.all([
    prisma.announcement.count({ where: { ...where, alertedAt: { gt: seenAt } } }),
    prisma.announcement.findMany({
      where,
      orderBy: { alertedAt: "desc" },
      take: MAX_ITEMS,
      select: { id: true, title: true, body: true, alertedAt: true },
    }),
  ]);
  const isPortal = profile.role === "eleve" || profile.role === "parent";
  return {
    unread,
    items: rows.map((a) => ({
      // An announced correction is a new arrival.
      key: `announcement:${a.id}:${a.alertedAt.getTime()}`,
      kind: "announcement_published",
      title: a.title,
      text: a.body.slice(0, EXCERPT),
      at: a.alertedAt.toISOString(),
      href:
        isPortal || profile.role === "intendant"
          ? "/me/announcements"
          : "/announcements",
      unread: a.alertedAt > seenAt,
    })),
  };
}

async function requestFeed(profile: SessionProfile, seenAt: Date): Promise<Feed> {
  const where = { establishmentId: profile.establishmentId };
  const [unread, rows] = await Promise.all([
    prisma.accountRequest.count({ where: { ...where, createdAt: { gt: seenAt } } }),
    prisma.accountRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_ITEMS,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        role: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    unread,
    items: rows.map((r) => ({
      key: `request:${r.id}`,
      kind: "account_request",
      title: `${r.lastName} ${r.firstName}`,
      text: "",
      role: r.role,
      at: r.createdAt.toISOString(),
      href: "/settings/users",
      unread: r.createdAt > seenAt,
    })),
  };
}

/** Students in difficulty, for the main teacher of their class. */
async function alertFeed(profile: SessionProfile, seenAt: Date): Promise<Feed> {
  if (!profile.staffId) return NONE;
  const rows = await prisma.studentAlert.findMany({
    where: {
      handledAt: null,
      class: { mainTeacherId: profile.staffId, schoolYear: { isCurrent: true } },
    },
    orderBy: { createdAt: "desc" },
    include: { student: { select: { firstName: true, lastName: true } } },
  });
  return {
    unread: rows.filter((a) => a.createdAt > seenAt).length,
    items: rows.slice(0, MAX_ITEMS).map((a) => ({
      key: `alert:${a.id}`,
      kind: "student_alert",
      title: `${a.student.lastName} ${a.student.firstName}`,
      text: "",
      alert: {
        kind: a.kind,
        before: a.before === null ? null : Number(a.before),
        after: a.after === null ? null : Number(a.after),
        days: a.days,
      },
      at: a.createdAt.toISOString(),
      href: `/students/${a.studentId}`,
      unread: a.createdAt > seenAt,
    })),
  };
}

/** Explanations of absences that nobody has answered yet. */
async function excuseFeed(profile: SessionProfile, seenAt: Date): Promise<Feed> {
  const rows = await getPendingExcuses(profile.establishmentId);
  return {
    unread: rows.filter((e) => e.createdAt > seenAt).length,
    items: rows.slice(0, MAX_ITEMS).map((e) => ({
      key: `excuse:${e.id}`,
      kind: "absence_excuse",
      title: `${e.name}${e.className ? ` (${e.className})` : ""}`,
      text: e.reason.slice(0, EXCERPT),
      at: e.createdAt.toISOString(),
      href: "/discipline",
      unread: e.createdAt > seenAt,
    })),
  };
}

const lessonName = {
  class: { select: { name: true } },
  subject: { select: { nameFr: true } },
} as const;
const titleOf = (note: {
  class: { name: string };
  subject: { nameFr: string };
}) => `${note.class.name} · ${note.subject.nameFr}`;

/** Lessons sent back to a teacher, and the answers to their corrections. */
async function answeredFeed(
  profile: SessionProfile,
  seenAt: Date
): Promise<Feed> {
  const { staffId, establishmentId } = profile;
  if (!staffId) return NONE;
  const [returned, corrections] = await Promise.all([
    prisma.lessonNote.findMany({
      where: {
        staffId,
        establishmentId,
        status: "draft",
        reviews: { some: { decision: "returned" } },
      },
      select: {
        id: true,
        ...lessonName,
        reviews: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    prisma.lessonCorrection.findMany({
      where: {
        note: { staffId, establishmentId },
        decidedAt: { gte: new Date(Date.now() - 14 * 86_400_000) },
      },
      include: { note: { select: { id: true, ...lessonName } } },
    }),
  ]);
  const items = [
    ...returned.map((n): FeedItem => {
      const [review] = n.reviews;
      return {
        key: `returned:${review.id}`,
        kind: "lesson_returned",
        title: titleOf(n),
        text: (review.remark ?? "").slice(0, EXCERPT),
        at: review.createdAt.toISOString(),
        href: `/lesson-book/session/${n.id}`,
        unread: review.createdAt > seenAt,
      };
    }),
    ...corrections.map((c): FeedItem => ({
      key: `corrected:${c.id}`,
      kind:
        c.status === "accepted"
          ? "lesson_correction_accepted"
          : "lesson_correction_refused",
      title: titleOf(c.note),
      text: c.reason.slice(0, EXCERPT),
      at: c.decidedAt!.toISOString(),
      href: `/lesson-book/session/${c.note.id}`,
      unread: c.decidedAt! > seenAt,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return {
    unread: items.filter((i) => i.unread).length,
    items: items.slice(0, MAX_ITEMS),
  };
}

/** Corrections asked for after a visa. */
async function correctionFeed(
  profile: SessionProfile,
  seenAt: Date
): Promise<Feed> {
  const rows = await prisma.lessonCorrection.findMany({
    where: {
      status: "pending",
      note: {
        establishmentId: profile.establishmentId,
        // Nobody decides on their own session.
        ...(profile.staffId
          ? { OR: [{ staffId: null }, { staffId: { not: profile.staffId } }] }
          : {}),
      },
    },
    include: { note: { select: { id: true, ...lessonName } } },
    orderBy: { createdAt: "desc" },
  });
  return {
    unread: rows.filter((c) => c.createdAt > seenAt).length,
    items: rows.slice(0, MAX_ITEMS).map((c) => ({
      key: `correction:${c.id}`,
      kind: "lesson_correction",
      title: titleOf(c.note),
      text: c.reason.slice(0, EXCERPT),
      at: c.createdAt.toISOString(),
      href: "/lesson-book/visas",
      unread: c.createdAt > seenAt,
    })),
  };
}

/** Attendance of teachers: written to each account by name. */
async function staffFeed(profile: SessionProfile, seenAt: Date): Promise<Feed> {
  const where = { userId: profile.id, channel: "app" as const };
  const [unread, rows] = await Promise.all([
    prisma.notification.count({ where: { ...where, createdAt: { gt: seenAt } } }),
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_ITEMS,
      select: {
        id: true,
        event: true,
        subject: true,
        body: true,
        href: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    unread,
    items: rows.map((n) => ({
      key: `notification:${n.id}`,
      kind: n.event,
      title: n.subject ?? "",
      text: n.body.split("\n\n")[0].slice(0, 3 * EXCERPT),
      at: n.createdAt.toISOString(),
      href: n.href ?? "/dashboard",
      unread: n.createdAt > seenAt,
    })),
  };
}

const fcfa = (amount: number) => `${amount.toLocaleString("fr-FR")}\u00a0FCFA`;

/** What the administration answered this bursar, and the limit it set. */
async function bursarFeed(
  profile: SessionProfile,
  seenAt: Date
): Promise<Feed> {
  const { id, establishmentId } = profile;
  const latest = { orderBy: { decidedAt: "desc" }, take: MAX_ITEMS } as const;
  const [expenses, cancellations, thresholds] = await Promise.all([
    prisma.expense.findMany({
      where: { establishmentId, recordedByUserId: id, decidedAt: { not: null } },
      ...latest,
      select: {
        id: true,
        number: true,
        beneficiary: true,
        amount: true,
        status: true,
        decidedAt: true,
        decisionNote: true,
      },
    }),
    prisma.cancellationRequest.findMany({
      where: {
        establishmentId,
        requestedByUserId: id,
        decidedAt: { not: null },
      },
      ...latest,
      select: {
        id: true,
        status: true,
        decidedAt: true,
        decisionNote: true,
        payment: { select: { receiptNumber: true, amount: true } },
        expense: { select: { number: true, amount: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { establishmentId, entityType: "expense_threshold" },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, createdAt: true, metadata: true },
    }),
  ]);
  const items = [
    ...expenses.map((e): FeedItem => ({
      key: `expense:${e.id}`,
      kind: e.status === "refused" ? "expense_refused" : "expense_accepted",
      title: `${e.number} · ${e.beneficiary}`,
      text: [fcfa(e.amount), e.decisionNote].filter(Boolean).join("\n"),
      at: e.decidedAt!.toISOString(),
      href: "/intendance/depenses",
      unread: e.decidedAt! > seenAt,
    })),
    ...cancellations.map((c): FeedItem => ({
      key: `cancellation:${c.id}`,
      kind:
        c.status === "accepted" ? "cancellation_accepted" : "cancellation_refused",
      title: c.payment?.receiptNumber ?? c.expense?.number ?? "",
      text: [
        fcfa(c.payment?.amount ?? c.expense?.amount ?? 0),
        c.decisionNote,
      ]
        .filter(Boolean)
        .join("\n"),
      at: c.decidedAt!.toISOString(),
      href: "/intendance/demandes",
      unread: c.decidedAt! > seenAt,
    })),
    ...thresholds.map((log): FeedItem => {
      const { to } = log.metadata as { to?: number | null };
      return {
        key: `threshold:${log.id}`,
        kind: "expense_threshold",
        title: to == null ? "—" : fcfa(to),
        text: "",
        threshold: to ?? null,
        at: log.createdAt.toISOString(),
        href: "/intendance/depenses",
        unread: log.createdAt > seenAt,
      };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return {
    unread: items.filter((i) => i.unread).length,
    items: items.slice(0, MAX_ITEMS),
  };
}

const FAMILY_PAGES: Partial<Record<NotificationEvent, string>> = {
  results_published: "/me/results",
  honour_roll: "/me/honour-roll",
  exam_sent: "/me/exams",
  absence_recorded: "/me/attendance",
  presence_recorded: "/me/attendance",
  fee_payment_recorded: "/me/fees",
  fee_due_reminder: "/me/fees",
};

/** Roll calls, report cards and fees, sent to the parent by name. */
async function familyFeed(profile: SessionProfile): Promise<Feed> {
  const [unread, rows] = await Promise.all([
    getUnreadCount(profile),
    getInbox(profile, MAX_ITEMS),
  ]);
  return {
    unread,
    items: rows.map((n) => {
      const page = FAMILY_PAGES[n.event];
      return {
        key: `notification:${n.id}`,
        kind: n.event,
        title: n.subject ?? "",
        // Roll calls end with when, by whom and for which subject.
        text: mainText(n).replace(/\n+/g, "\n").slice(0, 2 * EXCERPT),
        at: n.createdAt.toISOString(),
        href:
          n.href ??
          (page && n.studentId
            ? `${page}?child=${n.studentId}`
            : "/me/notifications"),
        unread: !n.readAt,
      };
    }),
  };
}

/** Pupils hear about their own report cards and rolls of honour. The rows are written once per
 *  guardian, hence the "distinct". */
async function resultFeed(profile: SessionProfile, seenAt: Date): Promise<Feed> {
  if (!profile.studentId) return NONE;
  const rows = await prisma.notification.findMany({
    where: {
      establishmentId: profile.establishmentId,
      studentId: profile.studentId,
      event: { in: ["results_published", "honour_roll"] },
      channel: "app",
    },
    distinct: ["subject"],
    orderBy: { createdAt: "desc" },
    take: MAX_ITEMS,
    select: { id: true, event: true, subject: true, createdAt: true },
  });
  const items = rows.map(
    (n): FeedItem => ({
      key: `result:${n.id}`,
      kind: n.event,
      title: n.subject ?? "",
      text: "",
      at: n.createdAt.toISOString(),
      href: FAMILY_PAGES[n.event] ?? "/me/results",
      unread: n.createdAt > seenAt,
    })
  );
  return { unread: items.filter((i) => i.unread).length, items };
}

/** The panel was opened: all it listed is seen, except messages, which stay
 *  unread until their conversation is opened. */
export async function markFeedSeen(profile: SessionProfile, upTo: Date) {
  await prisma.user.updateMany({
    where: { id: profile.id, notificationsSeenAt: { lt: upTo } },
    data: { notificationsSeenAt: upTo },
  });
}
