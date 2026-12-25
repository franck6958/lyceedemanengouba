"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, Mic, MicOff, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { findStudent, parseDictation } from "@/lib/voice-grades";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  abort: () => void;
  onresult:
    | ((e: { resultIndex: number; results: ArrayLike<Result> }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as Record<string, RecognitionClass | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
const noChange = () => () => {};

type Heard = {
  key: number;
  text: string;
  /** Null when nothing was understood. */
  given: { id: string; name: string; score: number; before: string } | null;
};

/**
 * Fills the grades by voice: a name and a grade, or grades alone in the order
 * of the list. They are only typed for the teacher, who checks and saves.
 */
export function VoiceDictation({
  students,
  gradeOf,
  onGrade,
  onUndo,
  onTurn,
}: {
  students: { id: string; name: string }[];
  /** What the field of a student shows now. */
  gradeOf: (id: string) => string;
  onGrade: (id: string, score: number) => void;
  onUndo: (id: string, before: string) => void;
  /** The student whose turn it is; null once dictation is over. */
  onTurn: (id: string | null) => void;
}) {
  const t = useTranslations("voiceGrades");
  const locale = useLocale();
  const supported = useSyncExternalStore(
    noChange,
    () => !!recognitionClass(),
    () => true
  );
  const [listening, setListening] = useState(false);
  const [turn, setTurn] = useState(0);
  const [interim, setInterim] = useState("");
  const [heard, setHeard] = useState<Heard[]>([]);
  const [problem, setProblem] = useState<"denied" | "failed" | null>(null);

  // Read by the browser's callbacks, which outlive the render that set them.
  const recognition = useRef<Recognition | null>(null);
  const position = useRef(0);
  const counter = useRef(0);
  const latest = useRef({ students, gradeOf, onGrade, onTurn });
  useEffect(() => {
    latest.current = { students, gradeOf, onGrade, onTurn };
  });
  useEffect(() => () => recognition.current?.abort(), []);

  const goTo = (index: number) => {
    const { students, onTurn } = latest.current;
    const next = Math.min(Math.max(index, 0), students.length);
    position.current = next;
    setTurn(next);
    const student = students[next];
    onTurn(student?.id ?? null);
    if (student) {
      document
        .getElementById(`score-${student.id}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  };

  const stop = () => {
    const current = recognition.current;
    recognition.current = null;
    current?.abort();
    setListening(false);
    setInterim("");
    latest.current.onTurn(null);
  };

  const add = (text: string, given: Heard["given"]) =>
    setHeard((all) =>
      [{ key: ++counter.current, text, given }, ...all].slice(0, 4)
    );

  const understand = (text: string) => {
    const said = parseDictation(text, locale === "en" ? "en" : "fr");
    if (said.length === 0) {
      add(text, null);
      return;
    }
    for (const what of said) {
      if (what.type === "stop") return stop();
      if (what.type !== "grade") {
        goTo(position.current + (what.type === "skip" ? 1 : -1));
        continue;
      }
      const { students, gradeOf, onGrade } = latest.current;
      const index = what.name
        ? findStudent(
            what.name,
            students.map((s) => s.name)
          )
        : position.current;
      const student = index === null ? undefined : students[index];
      if (index === null || !student) {
        add(what.name ? `${what.name} ${what.score}` : text, null);
        continue;
      }
      add(text, { ...student, score: what.score, before: gradeOf(student.id) });
      onGrade(student.id, what.score);
      goTo(index + 1);
    }
  };

  const start = () => {
    const Class = recognitionClass();
    if (!Class) return;
    const r = new Class();
    r.lang = locale === "en" ? "en-GB" : "fr-FR";
    // Android repeats what was said when listening without a break.
    r.continuous = !/android/i.test(navigator.userAgent);
    r.interimResults = true;
    r.onresult = (e) => {
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim();
        if (!e.results[i].isFinal) pending += `${text} `;
        else if (text && recognition.current === r) understand(text);
      }
      setInterim(pending.trim());
    };
    r.onerror = (e) => {
      // Silence is not a problem: listening starts again on its own.
      if (e.error === "no-speech" || e.error === "aborted") return;
      setProblem(
        ["not-allowed", "service-not-allowed", "audio-capture"].includes(
          e.error
        )
          ? "denied"
          : "failed"
      );
      stop();
    };
    r.onend = () => {
      if (recognition.current !== r) return;
      try {
        r.start();
      } catch {
        stop();
      }
    };
    setProblem(null);
    setHeard([]);
    recognition.current = r;
    try {
      r.start();
    } catch {
      setProblem("failed");
      recognition.current = null;
      return;
    }
    setListening(true);
    // Carries on from the first student without a grade.
    const first = students.findIndex((s) => !gradeOf(s.id).trim());
    goTo(first < 0 ? 0 : first);
  };

  const undo = (entry: Heard) => {
    if (!entry.given) return;
    onUndo(entry.given.id, entry.given.before);
    setHeard((all) => all.filter((h) => h.key !== entry.key));
    if (listening) goTo(students.findIndex((s) => s.id === entry.given!.id));
  };

  const current = students[turn];

  return (
    <section
      aria-label={t("title")}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:px-5",
        listening && "sticky top-20 z-20 border-primary shadow-lg lg:top-24"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          {listening ? (
            <>
              <p className="flex items-center gap-2 text-xs font-semibold text-destructive">
                <span
                  aria-hidden
                  className="size-2.5 rounded-full bg-destructive motion-safe:animate-pulse"
                />
                {t("listening")}
              </p>
              <p className="text-lg font-bold tracking-tight wrap-break-word">
                {current ? current.name : t("endOfList")}
              </p>
            </>
          ) : (
            <>
              <h2 className="font-bold tracking-tight">{t("title")}</h2>
              <p className="text-sm text-muted-foreground">
                {t(supported ? "intro" : "unsupported")}
              </p>
            </>
          )}
        </div>
        {supported && (
          <Button
            type="button"
            variant={listening ? "destructive" : "outline"}
            onClick={listening ? stop : start}
          >
            {listening ? <MicOff /> : <Mic />}
            {t(listening ? "stop" : "start")}
          </Button>
        )}
      </div>

      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t(problem)}
        </p>
      )}
      {listening && (
        <p className="min-h-5 text-sm text-muted-foreground italic">
          {interim || t("hint")}
        </p>
      )}
      {heard.length > 0 && (
        <ul aria-live="polite" className="flex flex-col gap-1.5 text-sm">
          {heard.slice(0, listening ? 2 : 4).map((h) => (
            <li key={h.key} className="flex items-center gap-2">
              {h.given ? (
                <CircleCheck
                  aria-hidden
                  className="size-4 shrink-0 text-success"
                />
              ) : (
                <CircleAlert
                  aria-hidden
                  className="size-4 shrink-0 text-warning"
                />
              )}
              <span className="min-w-0 flex-1 wrap-break-word">
                {h.given ? (
                  <>
                    <b>{h.given.name}</b> :{" "}
                    {String(h.given.score).replace(
                      ".",
                      locale === "fr" ? "," : "."
                    )}
                  </>
                ) : (
                  t("notUnderstood", { text: h.text })
                )}
              </span>
              {h.given && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`${t("undo")} : ${h.given.name}`}
                  onClick={() => undo(h)}
                >
                  <Undo2 />
                  {t("undo")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
