"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { LoaderCircle, Send } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { postMessage } from "../actions";

export function ReplyForm({ threadId }: { threadId: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();
  const canSend = !isPending && body.trim() !== "";

  const submit = () => {
    if (!canSend) return;
    startTransition(async () => {
      const res = await postMessage({ thread_id: threadId, body });
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      setBody("");
      router.refresh();
    });
  };

  return (
    // On phones, it stays above the navigation bar.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="sticky bottom-28 z-20 flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-lg lg:bottom-4"
    >
      <Textarea
        rows={1}
        maxLength={5000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
        aria-label={t("replyPlaceholder")}
        placeholder={t("replyPlaceholder")}
        className="max-h-40 min-h-10 resize-none border-transparent bg-transparent shadow-none dark:bg-transparent"
      />
      <Button
        type="submit"
        disabled={!canSend}
        title="Ctrl + Enter"
        aria-label={t("send")}
        className="max-sm:size-10 max-sm:p-0"
      >
        {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
        <span className="max-sm:hidden">{t("send")}</span>
      </Button>
    </form>
  );
}
