"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, type UserRole } from "@/lib/auth/session";
import { assertRecipientsAllowed, markThreadRead } from "@/lib/messaging";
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
  "secretariat",
  "enseignant",
  "eleve",
  "parent",
];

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
    return { error: error instanceof Error ? error.message : "unknown" };
  }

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

  const participant = await prisma.threadParticipant.findUnique({
    where: {
      threadId_userId: { threadId: parsed.data.thread_id, userId: profile.id },
    },
  });
  if (!participant) return { error: "forbidden" as const };

  try {
    await prisma.$transaction([
      prisma.message.create({
        data: {
          threadId: parsed.data.thread_id,
          authorId: profile.id,
          body: parsed.data.body,
        },
      }),
      prisma.thread.update({
        where: { id: parsed.data.thread_id },
        data: { lastMessageAt: new Date() },
      }),
      prisma.threadParticipant.updateMany({
        where: { threadId: parsed.data.thread_id, userId: profile.id },
        data: { lastReadAt: new Date() },
      }),
    ]);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  revalidatePath(`/messages/${parsed.data.thread_id}`);
  revalidatePath("/messages");
  return { success: true as const };
}
