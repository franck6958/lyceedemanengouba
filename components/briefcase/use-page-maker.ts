"use client";

import { useEffect, useRef, useState } from "react";
import type { DraftPage } from "@/lib/briefcase/device";
import { PdfError, pdfToPages } from "@/lib/briefcase/pdf";
import {
  detectPage,
  type Framing,
  framePage,
  toSource,
} from "@/lib/briefcase/pictures";

export type NewPage = Omit<DraftPage, "id">;

/** Turns photos, pictures and PDF files into pages, in the browser. */
export function usePageMaker<T>({
  room,
  add,
  onError,
}: {
  /** Whether one more page fits. */
  room: () => boolean;
  add: (page: NewPage, tag: T) => Promise<void> | void;
  onError: (error: unknown) => void;
}) {
  const [making, setMaking] = useState({ done: 0, total: 0 });
  const chain = useRef<Promise<void>>(Promise.resolve());
  const stop = useRef<AbortController>(new AbortController());

  /** One thing at a time: a phone has little memory, and the order matters. */
  const enqueue = (total: number, work: (signal: AbortSignal) => Promise<void>) => {
    const { signal } = stop.current;
    setMaking((m) => ({ ...m, total: m.total + total }));
    chain.current = chain.current.then(async () => {
      if (signal.aborted) return;
      try {
        await work(signal);
      } catch (error) {
        if (signal.aborted) return;
        console.error(error);
        onError(error);
      }
    });
    const own = chain.current;
    void own.then(() => {
      if (chain.current === own) setMaking({ done: 0, total: 0 });
    });
  };
  const advance = () => setMaking((m) => ({ ...m, done: m.done + 1 }));

  /** A photo of a sheet is straightened; a picture is left as it is. */
  const addPhotos = (photos: Blob[], straighten: boolean, tag: T) => {
    for (const photo of photos) {
      enqueue(1, async (signal) => {
        if (!room()) throw new PdfError("too_many_pages");
        const source = await toSource(photo);
        const framing: Framing = straighten
          ? { quad: await detectPage(source), turn: 0, clean: true }
          : { quad: null, turn: 0, clean: false };
        const made = await framePage(source, framing);
        if (signal.aborted) return;
        await add({ source, ...framing, ...made }, tag);
        advance();
      });
    }
  };
  const addPdf = (file: File, tag: T) =>
    enqueue(1, (signal) =>
      pdfToPages(
        file,
        async (picture, position, total) => {
          if (signal.aborted) return;
          if (!room()) throw new PdfError("too_many_pages");
          if (position === 1) {
            setMaking((m) => ({ ...m, total: m.total - 1 + total }));
          }
          await add(
            { source: picture.blob, quad: null, turn: 0, clean: false, ...picture },
            tag
          );
          advance();
        },
        signal
      )
    );
  const abort = () => {
    stop.current.abort();
    stop.current = new AbortController();
  };
  useEffect(
    () => () => {
      stop.current.abort();
      stop.current = new AbortController();
    },
    []
  );
  return { making, addPhotos, addPdf, abort };
}
