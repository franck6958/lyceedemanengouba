"use client";

import { useEffect, useRef } from "react";

type Props = { src: string; poster: string; label: string };

/**
 * Silent looping clip. It loads and plays only while on screen, and waits for
 * a tap when the visitor asked for less motion or less data.
 */
export function AppClip({ src, poster, label }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  // Set by a tap on the clip; scrolling must not undo that choice.
  const stopped = useRef(false);

  useEffect(() => {
    const video = ref.current!;
    const connection = (navigator as { connection?: { saveData?: boolean } })
      .connection;
    stopped.current =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !!connection?.saveData;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) video.pause();
        // A browser may refuse to start by itself: a tap still works.
        else if (!stopped.current) video.play().catch(() => {});
      },
      { threshold: 0.35 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const video = ref.current!;
    stopped.current = !video.paused;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  return (
    <div className="overflow-hidden rounded-[1.6rem] border bg-card shadow-xl max-md:rounded-3xl max-md:shadow-sm">
      <div aria-hidden className="h-1.5 bg-grad-tri max-md:h-1" />
      <video
        ref={ref}
        src={src}
        poster={poster}
        aria-label={label}
        width={1280}
        height={640}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        onClick={toggle}
        className="block aspect-2/1 h-auto w-full"
      />
    </div>
  );
}
