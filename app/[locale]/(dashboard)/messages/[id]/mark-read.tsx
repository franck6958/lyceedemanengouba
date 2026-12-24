"use client";

import { useEffect } from "react";
import { NOTIFICATIONS_READ_EVENT } from "@/components/notification-bell";
import { markRead } from "../actions";

/**
 * Marks the conversation as read once it is on screen. An action, unlike the
 * page itself, also clears the list kept by the browser, which still says unread.
 */
export function MarkRead({
  threadId,
  messageId,
}: {
  threadId: string;
  messageId?: string;
}) {
  useEffect(() => {
    markRead(threadId)
      .then(() => window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT)))
      .catch(() => {});
  }, [threadId, messageId]);
  return null;
}
