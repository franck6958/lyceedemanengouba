"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, Pause, Play, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { MentionLang } from "@/lib/mentions";
import type { Sentence } from "@/lib/report-speech";
import { cn } from "@/lib/utils";

const LANGS: { id: MentionLang; name: string }[] = [
  { id: "fr", name: "Français" },
  { id: "en", name: "English" },
];

/** A little slower than usual speech, to be followed easily. */
const RATE = 0.95;

type Problem = "unsupported" | "noVoice" | "failed";

/**
 * Reads the sentences with the voice of the phone. One sentence at a time:
 * some browsers cut long texts, and others cannot pause inside one.
 */
export function ReportReader({
  texts,
  initial,
}: {
  texts: Record<MentionLang, Sentence[]>;
  initial: MentionLang;
}) {
  const t = useTranslations("listen");
  const [lang, setLang] = useState(initial);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Changes at each start and stop: the voice stopped before says nothing more. */
  const run = useRef(0);
  const current = useRef<HTMLButtonElement>(null);
  const sentences = texts[lang];

  const stop = useCallback(() => {
    run.current++;
    window.speechSynthesis?.cancel();
    setPlaying(false);
  }, []);

  // Leaving the page or the app must silence it.
  useEffect(() => {
    // The list of voices is only filled after it has been asked for.
    window.speechSynthesis?.getVoices();
    const onHide = () => document.hidden && stop();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (playing) {
      current.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [at, playing]);

  const play = (from: number, language = lang) => {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      setProblem("unsupported");
      return;
    }
    const mine = ++run.current;
    synth.cancel();
    const voices = synth.getVoices();
    const voiceOf = (wanted: MentionLang) => {
      const spoken = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(wanted)
      );
      // One of the phone itself works without a network.
      return spoken.find((v) => v.localService) ?? spoken[0] ?? null;
    };
    // Some phones never list their voices, but still speak.
    setProblem(voices.length > 0 && !voiceOf(language) ? "noVoice" : null);
    setPlaying(true);

    const list = texts[language];
    const say = (i: number) => {
      if (run.current !== mine) return;
      if (i >= list.length) {
        setPlaying(false);
        setAt(0);
        return;
      }
      setAt(i);
      const utterance = new SpeechSynthesisUtterance(list[i].text);
      utterance.lang = list[i].lang === "en" ? "en-GB" : "fr-FR";
      const voice = voiceOf(list[i].lang);
      if (voice) utterance.voice = voice;
      utterance.rate = RATE;
      utterance.onend = () => say(i + 1);
      utterance.onerror = () => {
        if (run.current !== mine) return;
        setPlaying(false);
        setProblem("failed");
      };
      synth.speak(utterance);
    };
    say(from);
  };

  const choose = (next: MentionLang) => {
    if (next === lang) return;
    const wasPlaying = playing;
    stop();
    setLang(next);
    setAt(0);
    setProblem(null);
    if (wasPlaying) play(0, next);
  };

  return (
    <>
      <section className="flex flex-col items-center gap-5 rounded-2xl bg-hero px-5 py-7 text-white shadow-sm">
        <div
          role="group"
          aria-label={t("language")}
          className="flex gap-1 rounded-full bg-white/15 p-1"
        >
          {LANGS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              lang={id}
              aria-pressed={id === lang}
              onClick={() => choose(id)}
              className={cn(
                "min-h-10 rounded-full px-5 text-sm font-bold transition-colors",
                id === lang ? "bg-white text-[#34248a]" : "hover:bg-white/10"
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => (playing ? stop() : play(at))}
          aria-label={t(playing ? "pause" : at > 0 ? "resume" : "play")}
          className="grid size-24 place-items-center rounded-full bg-white text-[#34248a] shadow-lg transition-transform hover:scale-105 active:scale-95"
        >
          {playing ? (
            <Pause aria-hidden className="size-10" fill="currentColor" />
          ) : (
            <Play aria-hidden className="ms-1.5 size-10" fill="currentColor" />
          )}
        </button>
        <p className="font-semibold">
          {t(playing ? "pause" : at > 0 ? "resume" : "play")}
        </p>
        <div
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={sentences.length}
          aria-valuenow={playing || at > 0 ? at + 1 : 0}
          className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/25"
        >
          <span
            className="block h-full rounded-full bg-white transition-[width] duration-500"
            style={{
              width: `${((playing || at > 0 ? at + 1 : 0) / sentences.length) * 100}%`,
            }}
          />
        </div>
      </section>

      {problem && (
        <p
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 px-5 py-4 text-sm"
        >
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-warning"
          />
          {t(`problems.${problem}`, { lang })}
        </p>
      )}

      <section className="rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-3 px-2 pb-1">
          <h2 className="font-bold tracking-tight">{t("text")}</h2>
          {at > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (playing) play(0);
                else setAt(0);
              }}
            >
              <RotateCcw />
              {t("restart")}
            </Button>
          )}
        </div>
        <ol lang={lang}>
          {sentences.map((sentence, i) => {
            const active = i === at && (playing || at > 0);
            return (
              <li key={`${lang}-${i}`} lang={sentence.lang}>
                <button
                  ref={active ? current : undefined}
                  type="button"
                  aria-current={active || undefined}
                  onClick={() => play(i)}
                  className={cn(
                    "w-full scroll-my-32 rounded-xl px-3 py-2.5 text-start text-lg leading-relaxed transition-colors hover:bg-muted/60",
                    active && "bg-brand-soft font-semibold text-brand-ink"
                  )}
                >
                  {sentence.text}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="px-3 pt-2 text-xs text-muted-foreground">{t("tapHint")}</p>
      </section>
    </>
  );
}
