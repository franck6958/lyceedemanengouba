"use client";

import { useEffect } from "react";
import { NOTIFICATIONS_READ_EVENT } from "@/components/notification-bell";
import { markRead } from "../actions";

/**
 * Marks the conversation as read once it is on screen: its author sees it, so a
 * page left open behind other windows does not count. An action, unlike the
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
    const mark = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", mark);
      markRead(threadId)
        .then(() => window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT)))
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", mark);
    mark();
    return () => document.removeEventListener("visibilitychange", mark);
  }, [threadId, messageId]);
  return null;
}
