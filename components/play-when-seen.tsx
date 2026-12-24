"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type Props = {
  as?: "div" | "li" | "article" | "details";
  /** The part of the element that must be on screen before it plays. */
  threshold?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

/** Holds the "scene-*" animations inside it until it is on screen. */
export function PlayWhenSeen({
  as = "div",
  threshold = 0.6,
  children,
  ...props
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [threshold]);

  // The other tags take the same props; this only settles the type of the ref.
  const Tag = as as "div";
  return (
    <Tag ref={ref} data-scene={seen ? "playing" : "waiting"} {...props}>
      {children}
    </Tag>
  );
}

/** Comes into place when scrolled to, `delay` seconds after its neighbours. */
export function Reveal({
  delay = 0,
  className,
  ...props
}: Omit<Props, "style" | "threshold"> & { delay?: number }) {
  return (
    <PlayWhenSeen
      threshold={0.1}
      className={cn("scene-enter", className)}
      style={{ "--delay": `${delay}s` } as CSSProperties}
      {...props}
    />
  );
}
