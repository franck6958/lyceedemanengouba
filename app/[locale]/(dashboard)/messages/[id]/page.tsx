import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { getThread } from "@/lib/messaging";
import { Conversation } from "./conversation";
import { MarkRead } from "./mark-read";
import { ReplyForm } from "./reply-form";

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireSession();
  const t = await getTranslations("messages");

  const thread = await getThread(profile, id);
  if (!thread) notFound();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        href="/messages"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>
      <Conversation thread={thread} />
      <ReplyForm threadId={thread.id} />
      {thread.unread && (
        <MarkRead threadId={thread.id} messageId={thread.messages.at(-1)?.id} />
      )}
    </div>
  );
}
