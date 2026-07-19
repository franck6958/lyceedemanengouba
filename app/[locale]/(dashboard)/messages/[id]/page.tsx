import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth/session";
import { getThread, markThreadRead } from "@/lib/messaging";
import { ReplyForm } from "./reply-form";

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireSession();
  const t = await getTranslations("messages");
  const locale = await getLocale();

  const thread = await getThread(profile, id);
  if (!thread) notFound();

  await markThreadRead(profile, id);

  const dtf = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/messages"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("back")}
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>{thread.subject}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {thread.participants.join(", ")}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {thread.messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col gap-1 rounded-lg border p-3 ${
                m.isMine ? "ml-8 bg-primary/5" : "mr-8"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {m.isMine ? t("you") : m.authorName}
                </span>
                <span>{dtf.format(m.createdAt)}</span>
              </div>
              <p className="whitespace-pre-line text-sm">{m.body}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <ReplyForm threadId={thread.id} />
    </div>
  );
}
