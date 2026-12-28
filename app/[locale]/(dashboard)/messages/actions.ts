"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { actionFailed } from "@/lib/action-error";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, type UserRole } from "@/lib/auth/session";
import {
  assertRecipientsAllowed,
  markThreadRead,
} from "@/lib/messaging";
import { nameSelect, userDisplayName } from "@/lib/user-name";
import { pushToUsers } from "@/lib/notifications";
import {
  createThreadSchema,
  postMessageSchema,
  type CreateThreadValues,
  type PostMessageValues,
} from "@/lib/validation/messages";

const ALL_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "enseignant",
  "eleve",
  "parent",
  "intendant",
];

/** Alerts the other people of a conversation on their devices. */
function pushMessage(authorId: string, threadId: string, body: string) {
  after(async () => {
    const author = await prisma.user.findUnique({
      where: { id: authorId },
      select: nameSelect,
    });
    if (!author) return;
    await pushToUsers(
      { id: { not: authorId }, threadParticipations: { some: { threadId } } },
      {
        title: userDisplayName(author),
        body: body.slice(0, 300),
        url: `/messages/${threadId}`,
      }
    );
  });
}

export async function createThread(values: CreateThreadValues) {
  const profile = await requireActionProfile(...ALL_ROLES);
  const parsed = createThreadSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const recipientIds = [
    ...new Set(parsed.data.recipient_ids.filter((id) => id !== profile.id)),
  ];
  if (recipientIds.length === 0) return { error: "no_recipients" as const };
  if (!(await assertRecipientsAllowed(profile, recipientIds))) {
    return { error: "forbidden" as const };
  }

  let threadId: string;
  try {
    const thread = await prisma.thread.create({
      data: {
        establishmentId: profile.establishmentId,
        subject: parsed.data.subject,
        createdById: profile.id,
        participants: {
          create: [
            { userId: profile.id, lastReadAt: new Date() },
            ...recipientIds.map((id) => ({ userId: id })),
          ],
        },
        messages: { create: { authorId: profile.id, body: parsed.data.body } },
      },
    });
    threadId = thread.id;
  } catch (error) {
    return actionFailed(error);
  }

  pushMessage(profile.id, threadId, parsed.data.body);
  revalidatePath("/messages");
  return { success: true as const, threadId };
}

export async function markRead(threadId: string) {
  const profile = await requireActionProfile(...ALL_ROLES);
  await markThreadRead(profile, threadId);
  revalidatePath("/", "layout");
}

export async function postMessage(values: PostMessageValues) {
  const profile = await requireActionProfile(...ALL_ROLES);
  const parsed = postMessageSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { id, thread_id: threadId, body } = parsed.data;
  const attachmentIds = [...new Set(parsed.data.attachment_ids)];
  const participant = await prisma.threadParticipant.findUnique({
    where: { threadId_userId: { threadId, userId: profile.id } },
  });
  if (!participant) return { error: "forbidden" as const };

  let firstFile: string | undefined;
  try {
    await prisma.$transaction(async (db) => {
      const { createdAt } = await db.message.create({
        data: { id, threadId, authorId: profile.id, body },
      });
      if (attachmentIds.length > 0) {
        const { count } = await db.messageAttachment.updateMany({
          where: {
            id: { in: attachmentIds },
            uploaderId: profile.id,
            threadId,
            messageId: null,
          },
          data: { messageId: id },
        });
        if (count !== attachmentIds.length) throw new Error("attachments");
        const file = await db.messageAttachment.findFirst({
          where: { messageId: id },
          orderBy: { createdAt: "asc" },
          select: { name: true },
        });
        firstFile = file?.name;
      }
      await db.thread.update({
        where: { id: threadId },
        data: { lastMessageAt: createdAt },
      });
      await db.threadParticipant.updateMany({
        where: { threadId, userId: profile.id },
        data: { lastReadAt: createdAt },
      });
    });
  } catch (error) {
    // A second try of a message that did arrive: the first answer was lost.
    const arrived = await prisma.message
      .findFirst({
        where: { id, threadId, authorId: profile.id },
        select: { id: true },
      })
      .catch(() => null);
    if (!arrived) {
      console.error("post_message_failed", error);
      return { error: "unknown" as const };
    }
    revalidatePath("/", "layout");
    return { success: true as const };
  }

  pushMessage(profile.id, threadId, body || (firstFile ?? ""));
  revalidatePath("/", "layout");
  return { success: true as const };
}
