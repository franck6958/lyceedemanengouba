import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/auth/session";
import { getThread } from "@/lib/messaging";
import { Conversation } from "./conversation";
import { MarkRead } from "./mark-read";

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireAccount();
  const thread = await getThread(profile, id);
  if (!thread) notFound();

  return (
    <>
      <Conversation key={thread.id} thread={thread} />
      {thread.unread && (
        <MarkRead threadId={thread.id} messageId={thread.messages.at(-1)?.id} />
      )}
    </>
  );
}
