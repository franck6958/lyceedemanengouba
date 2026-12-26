"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * The list and the conversation: side by side from tablets up, two screens on
 * phones. There, the conversation covers the whole screen.
 */
export function MessagesFrame({
  list,
  children,
}: {
  list: ReactNode;
  children: ReactNode;
}) {
  const isOpen = useSelectedLayoutSegment() !== null;
  const pane = useRef<HTMLDivElement>(null);

  // The keyboard of a phone covers the page without resizing it: follow what
  // stays visible, so that the message being written is never hidden.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !isOpen) return;
    const fit = () => {
      pane.current?.style.setProperty("--pane-h", `${viewport.height}px`);
      pane.current?.style.setProperty("--pane-top", `${viewport.offsetTop}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [isOpen]);

  return (
    // No entrance animation here: it would move the phone's full screen.
    <div className="animate-none! md:grid md:h-[calc(100dvh-13rem)] md:min-h-[28rem] md:grid-cols-[18.5rem_minmax(0,1fr)] md:overflow-hidden md:rounded-2xl md:border md:bg-card md:shadow-sm lg:h-[calc(100dvh-8.5rem)] xl:grid-cols-[23rem_minmax(0,1fr)]">
      <div
        className={cn(
          "min-h-0 flex-col max-md:overflow-hidden max-md:rounded-2xl max-md:border max-md:bg-card max-md:shadow-sm md:flex md:border-e",
          isOpen ? "max-md:hidden" : "flex"
        )}
      >
        {list}
      </div>
      <div
        ref={pane}
        className={cn(
          "min-h-0 min-w-0 flex-col bg-card md:flex",
          isOpen
            ? "flex max-md:fixed max-md:inset-x-0 max-md:top-[var(--pane-top,0px)] max-md:z-50 max-md:h-[var(--pane-h,100dvh)] max-md:pb-[env(safe-area-inset-bottom)]"
            : "max-md:hidden"
        )}
      >
        {children}
      </div>
    </div>
  );
}
