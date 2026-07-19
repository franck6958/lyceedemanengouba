"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { postMessage } from "../actions";

export function ReplyForm({ threadId }: { threadId: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = () => {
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
    <div className="flex flex-col gap-2">
      <Textarea
        rows={3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={t("replyPlaceholder")}
      />
      <Button
        className="self-end"
        disabled={isPending || !body.trim()}
        onClick={submit}
      >
        <Send className="size-4" />
        {t("send")}
      </Button>
    </div>
  );
}
