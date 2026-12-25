import { useTranslations } from "next-intl";
import { Check, CheckCheck, CircleAlert, Clock } from "lucide-react";
import type { MessageStatus } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";

export type SendState = MessageStatus | "sending" | "failed";

const ICONS = {
  sending: Clock,
  failed: CircleAlert,
  sent: Check,
  received: CheckCheck,
  read: CheckCheck,
};

/** One tick when sent, two when received, coloured once read. */
export function MessageTicks({
  status,
  readClassName,
  className,
}: {
  status: SendState;
  readClassName: string;
  className?: string;
}) {
  const t = useTranslations("messages.status");
  const Icon = ICONS[status];
  return (
    <span title={t(status)} className="inline-flex shrink-0">
      <Icon
        aria-hidden
        className={cn("size-4", className, status === "read" && readClassName)}
      />
      <span className="sr-only">{t(status)}</span>
    </span>
  );
}
