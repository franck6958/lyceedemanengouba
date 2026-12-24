"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Holds the "scene-*" animations inside it until most of it is on screen. */
export function PlayWhenSeen({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.6 },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-scene={seen ? "playing" : "waiting"}
      className={className}
    >
      {children}
    </div>
  );
}
