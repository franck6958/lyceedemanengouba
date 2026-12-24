"use client";

import { useEffect } from "react";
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
    markRead(threadId).catch(() => {});
  }, [threadId, messageId]);
  return null;
}
