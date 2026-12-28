import { type ReactNode, Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { CloudOff } from "lucide-react";
import { requireAccount, type SessionProfile } from "@/lib/auth/session";
import { getMessagingDirectory, getUserThreads } from "@/lib/messaging";
import { MessagesFrame } from "./frame";
import { PaneMessage } from "./pane-message";
import { ThreadListSkeleton } from "./skeletons";
import { ThreadList } from "./thread-list";

export default async function MessagesLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await requireAccount();
  return (
    <MessagesFrame
      list={
        <Suspense fallback={<ThreadListSkeleton />}>
          <Threads profile={profile} />
        </Suspense>
      }
    >
      {children}
    </MessagesFrame>
  );
}

async function Threads({ profile }: { profile: SessionProfile }) {
  const data = await Promise.all([
    getUserThreads(profile),
    getMessagingDirectory(profile),
  ]).catch((error) => {
    console.error("threads_failed", error);
    return null;
  });
  if (!data) {
    const t = await getTranslations("messages");
    return (
      <PaneMessage
        icon={CloudOff}
        tone="bg-destructive/10 text-destructive"
        title={t("loadErrorTitle")}
        text={t("loadErrorText")}
      />
    );
  }
  const [threads, directory] = data;
  return <ThreadList threads={threads} directory={directory} />;
}
