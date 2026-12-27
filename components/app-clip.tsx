"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

type Props = { src: string; poster: string; label: string; play: string; pause: string };

/**
 * Silent looping clip. It loads and plays only while on screen, and waits for
 * the button when the visitor asked for less motion or less data.
 */
export function AppClip({ src, poster, label, play, pause }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  // Set by the button; scrolling must not undo that choice.
  const stopped = useRef(false);
  const [playing, setPlaying] = useState(false);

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
        // A browser may refuse to start by itself: the button remains.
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

  const Icon = playing ? Pause : Play;
  return (
    <div className="relative overflow-hidden rounded-[1.6rem] border bg-card shadow-xl max-md:rounded-3xl max-md:shadow-sm">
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
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="block aspect-2/1 h-auto w-full"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? pause : play}
        className="absolute bottom-3 end-3 grid size-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Icon aria-hidden className="size-5" />
      </button>
    </div>
  );
}
