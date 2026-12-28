"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, MessagesSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { createThread } from "@/app/[locale]/(dashboard)/messages/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";

/** Starts a conversation with the teacher, about this exam. */
export function WriteTeacher({
  teacher,
  subject,
}: {
  teacher: { userId: string; name: string };
  subject: string;
}) {
  const t = useTranslations("exams");
  const tMessages = useTranslations("messages");
  const router = useRouter();
  const id = useId();
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();
  const send = () =>
    startTransition(async () => {
      const result = await createThread({
        subject: subject.slice(0, 200),
        body,
        recipient_ids: [teacher.userId],
      }).catch(() => null);
      if (result && "threadId" in result) router.push(`/messages/${result.threadId}`);
      else toast.error(tMessages("error"));
    });
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="lg" className="w-full">
          <MessagesSquare aria-hidden />
          {t("write")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("write")}</DialogTitle>
          <DialogDescription>
            {teacher.name} · {subject}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor={id}>{tMessages("message")}</Label>
          <Textarea
            id={id}
            rows={5}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button type="button" disabled={isPending || !body.trim()} onClick={send}>
            {isPending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Send aria-hidden />
            )}
            {tMessages("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
