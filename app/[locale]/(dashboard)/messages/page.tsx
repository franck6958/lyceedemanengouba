import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card } from "@/components/ui/card";
import { requireSession } from "@/lib/auth/session";
import { getUserThreads, getMessagingDirectory } from "@/lib/messaging";
import { formatDate } from "@/lib/format";
import { NewThreadDialog } from "./new-thread-dialog";

export default async function MessagesPage() {
  const profile = await requireSession();
  const t = await getTranslations("messages");
  const [threads, directory] = await Promise.all([
    getUserThreads(profile),
    getMessagingDirectory(profile),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <NewThreadDialog directory={directory} />
      </div>

      {threads.length === 0 ? (
        <Card className="py-10 text-center text-sm text-muted-foreground">
          {t("empty")}
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {threads.map((th) => (
            <Link key={th.id} href={`/messages/${th.id}`}>
              <Card className="flex flex-row items-center gap-3 p-4 transition-colors hover:border-primary/30">
                {th.unread && (
                  <span
                    aria-label={t("unread")}
                    className="size-2 shrink-0 rounded-full bg-primary"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p
                      className={`truncate ${th.unread ? "font-semibold" : "font-medium"}`}
                    >
                      {th.subject}
                    </p>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {th.participants.join(", ")}
                    {th.preview ? ` — ${th.preview}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(th.lastMessageAt)}
                </span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
