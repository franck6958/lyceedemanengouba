"use client";

import { useEffect } from "react";

/** Opens the conversation on its latest message, and follows new ones. */
export function ScrollToLatest({ messageId }: { messageId?: string }) {
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      })
    );
    return () => cancelAnimationFrame(frame);
  }, [messageId]);
  return null;
}
