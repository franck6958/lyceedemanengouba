import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth/session";
import { getUserThreads, getMessagingDirectory } from "@/lib/messaging";
import { NewThreadDialog } from "./new-thread-dialog";
import { ThreadList } from "./thread-list";

export default async function MessagesPage() {
  const profile = await requireSession();
  const t = await getTranslations("messages");
  const [threads, directory] = await Promise.all([
    getUserThreads(profile),
    getMessagingDirectory(profile),
  ]);

  const unread = threads.filter((thread) => thread.unread).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-grad-soft p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("unreadCount", { count: unread })}
          </p>
        </div>
        <NewThreadDialog directory={directory} />
      </section>
      <ThreadList threads={threads} />
    </div>
  );
}
