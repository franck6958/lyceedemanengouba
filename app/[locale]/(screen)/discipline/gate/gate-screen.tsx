"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslations } from "next-intl";
import {
  CircleCheck,
  CircleX,
  Clock,
  CloudOff,
  LoaderCircle,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { StudentPhoto } from "@/components/child-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import {
  RECENT,
  cardTokenIn,
  type GateAnswer,
  type GatePassage,
  type GateStudent,
} from "@/lib/gate-types";
import { cn } from "@/lib/utils";
import { GateCamera } from "./gate-camera";
import { playTone, unlockSound } from "./gate-sound";
import {
  forgetScan,
  keepScan,
  subscribeToScans,
  waitingScans,
  type WaitingScan,
} from "./waiting-scans";

/** A card still in front of the camera is not a second passage. */
const SAME_CARD_MS = 4_000;
const RETRY_MS = 10_000;

type Refusal = "expired" | "left" | "unknown" | "unknownNumber" | "error" | "signedOut";

type Result =
  | ({ status: "arrived" | "already" } & GatePassage)
  | { status: "check"; student: GateStudent }
  | { status: "queued" | Refusal };

class NoNetwork extends Error {}
class SignedOut extends Error {}

async function ask(body: object): Promise<GateAnswer> {
  let response: Response;
  try {
    response = await fetch("/api/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new NoNetwork();
  }
  if (response.status === 401 || response.status === 403) throw new SignedOut();
  // The server is there but could not answer: worth another try later.
  if (response.status >= 500) throw new NoNetwork();
  if (!response.ok) throw new Error("gate_refused");
  return response.json();
}

export function GateScreen({
  total: initialTotal,
  expected,
  passages,
}: {
  total: number;
  expected: number;
  passages: GatePassage[];
}) {
  const t = useTranslations("gate");
  const [total, setTotal] = useState(initialTotal);
  const [recent, setRecent] = useState(passages);
  const [result, setResult] = useState<Result | null>(null);
  /** Makes each answer appear anew, even twice the same. */
  const [turn, setTurn] = useState(0);
  const [muted, setMuted] = useState(false);
  const [typing, setTyping] = useState(false);
  const waiting = useSyncExternalStore(
    subscribeToScans,
    () => waitingScans().length,
    () => 0
  );
  const lastRead = useRef({ text: "", at: 0 });
  const sending = useRef(false);

  const show = (next: Result) => {
    setResult(next);
    setTurn((n) => n + 1);
    if (next.status === "check") return;
    playTone(
      next.status === "arrived"
        ? "ok"
        : next.status === "already" || next.status === "queued"
          ? "again"
          : "refused",
      muted
    );
  };

  const record = (answer: GateAnswer) => {
    if (answer.status !== "arrived" && answer.status !== "already") return;
    setTotal(answer.total);
    if (answer.status === "arrived") {
      setRecent((list) =>
        [
          answer,
          ...list.filter((p) => p.student.id !== answer.student.id),
        ].slice(0, RECENT)
      );
    }
  };

  const onRead = async (text: string) => {
    const now = Date.now();
    const same =
      lastRead.current.text === text &&
      now - lastRead.current.at < SAME_CARD_MS;
    lastRead.current = { text, at: now };
    if (same) return;

    const token = cardTokenIn(text);
    if (!token) return show({ status: "unknown" });
    const scan = { token, at: new Date(now).toISOString() };
    try {
      const answer = await ask(scan);
      record(answer);
      show(answer);
    } catch (error) {
      if (error instanceof NoNetwork) {
        keepScan(scan);
        show({ status: "queued" });
      } else {
        show({ status: error instanceof SignedOut ? "signedOut" : "error" });
      }
    }
  };

  /** Sends what was kept while the network was down, one after the other. */
  const sendWaiting = useEffectEvent(async () => {
    if (sending.current || waitingScans().length === 0) return;
    sending.current = true;
    try {
      let scan: WaitingScan | undefined;
      while ((scan = waitingScans()[0])) {
        try {
          const answer = await ask(scan);
          record(answer);
          // Refused after all: the person at the gate has to know.
          if (answer.status !== "arrived" && answer.status !== "already") {
            show(answer);
          }
        } catch (error) {
          if (error instanceof NoNetwork || error instanceof SignedOut) return;
        }
        forgetScan(scan);
      }
    } finally {
      sending.current = false;
    }
  });
  useEffect(() => {
    const send = () => void sendWaiting();
    send();
    const timer = setInterval(send, RETRY_MS);
    window.addEventListener("online", send);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", send);
    };
  }, []);

  const onNumber = async (matricule: string, confirmed: boolean) => {
    unlockSound();
    setTyping(true);
    try {
      const answer = await ask({ matricule, confirmed });
      record(answer);
      show(answer.status === "unknown" ? { status: "unknownNumber" } : answer);
      return answer.status === "arrived" || answer.status === "already";
    } catch (error) {
      show({ status: error instanceof SignedOut ? "signedOut" : "error" });
      return false;
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-landing">
      <header className="glass sticky top-0 z-20 flex items-center gap-2 border-b px-3 py-2.5 sm:gap-4 sm:px-5">
        <Button asChild variant="ghost" size="icon">
          <Link href="/discipline" aria-label={t("close")} title={t("close")}>
            <X className="size-5" />
          </Link>
        </Button>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate font-bold tracking-tight sm:text-lg">
            {t("title")}
          </h1>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            {t("counter", { total, expected })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="ms-auto"
          aria-pressed={!muted}
          aria-label={t("sound")}
          title={t("sound")}
          onClick={() => setMuted(!muted)}
        >
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </Button>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-5">
        <GateCamera
          className="h-[42dvh] min-h-72 lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]"
          onRead={(text) => void onRead(text)}
        />

        <div className="flex min-w-0 flex-col gap-4">
          {waiting > 0 && (
            <p
              role="status"
              className="flex items-center gap-2.5 rounded-xl bg-warning/10 px-4 py-3 text-sm font-semibold"
            >
              <CloudOff aria-hidden className="size-4 shrink-0 text-warning" />
              {t("waiting", { count: waiting })}
            </p>
          )}

          <div aria-live="assertive">
            {result && (
              <ResultCard
                key={turn}
                result={result}
                busy={typing}
                onConfirm={(student) => void onNumber(student.matricule, true)}
                onCancel={() => setResult(null)}
              />
            )}
          </div>

          <form
            className="rounded-2xl border bg-card p-4 shadow-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const matricule = String(
                new FormData(form).get("matricule")
              ).trim();
              if (!matricule) return;
              await onNumber(matricule, false);
              form.reset();
            }}
          >
            <Label htmlFor="matricule" className="font-bold">
              {t("forgotten")}
            </Label>
            <div className="mt-2 flex gap-2">
              <Input
                id="matricule"
                name="matricule"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={60}
                placeholder={t("matricule")}
              />
              <Button type="submit" variant="outline" disabled={typing}>
                {typing ? <LoaderCircle className="animate-spin" /> : <Search />}
                {t("find")}
              </Button>
            </div>
          </form>

          <section className="rounded-2xl border bg-card p-4 shadow-sm">
            <h2 className="mb-2 font-bold tracking-tight">{t("recent")}</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noneYet")}</p>
            ) : (
              <ul className="divide-y">
                {recent.map(({ student, time, late }) => (
                  <li key={student.id} className="flex items-center gap-3 py-2">
                    <Face student={student} className="size-10 rounded-full text-xs" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate text-sm font-semibold">
                        {student.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {student.className}
                      </p>
                    </div>
                    {late && <LateBadge />}
                    <span className="text-sm font-bold tabular-nums">{time}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function Face({
  student,
  className,
}: {
  student: GateStudent;
  className?: string;
}) {
  return student.photoUrl ? (
    <StudentPhoto src={student.photoUrl} className={className} />
  ) : (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center bg-grad-nav font-bold text-white dark:text-[#140f22]",
        className
      )}
    >
      {student.name.charAt(0)}
    </span>
  );
}

function LateBadge() {
  const t = useTranslations("gate");
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-foreground">
      <Clock aria-hidden className="size-3.5 text-warning" />
      {t("late")}
    </span>
  );
}

const TONES = {
  good: "bg-[#0b6e61] text-white",
  notice: "bg-[#92400e] text-white",
  bad: "bg-[#a3153a] text-white",
  ask: "border bg-card",
};

function ResultCard({
  result,
  busy,
  onConfirm,
  onCancel,
}: {
  result: Result;
  busy: boolean;
  onConfirm: (student: GateStudent) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("gate");
  const { status } = result;

  if (status === "check") {
    return (
      <section className={cn("animate-in-up rounded-3xl p-4 shadow-sm", TONES.ask)}>
        <h2 className="font-bold">{t("isThem")}</h2>
        <Person student={result.student} />
        <div className="mt-4 flex gap-2">
          <Button
            className="flex-1"
            disabled={busy}
            onClick={() => onConfirm(result.student)}
          >
            {t("confirm")}
          </Button>
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      </section>
    );
  }

  if (status === "arrived" || status === "already") {
    const Icon = status === "arrived" ? CircleCheck : Clock;
    return (
      <section
        className={cn(
          "animate-in-up rounded-3xl p-4 shadow-md",
          status === "arrived" ? TONES.good : TONES.notice
        )}
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon aria-hidden className="size-6 shrink-0" />
          {t(`status.${status}`, { time: result.time })}
        </h2>
        <Person student={result.student}>
          {status === "arrived" && (
            <span className="mt-1.5 flex flex-wrap items-center gap-2 font-semibold tabular-nums">
              {t("at", { time: result.time })}
              {result.late && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-bold text-[#92400e]">
                  {t("late")}
                </span>
              )}
            </span>
          )}
        </Person>
      </section>
    );
  }

  const queued = status === "queued";
  const Icon = queued ? CloudOff : CircleX;
  return (
    <section
      className={cn(
        "animate-in-up flex items-start gap-3 rounded-3xl p-5 shadow-md",
        queued ? TONES.notice : TONES.bad
      )}
    >
      <Icon aria-hidden className="size-7 shrink-0" />
      <div>
        <h2 className="text-lg font-bold">{t(`status.${status}`)}</h2>
        {t.has(`hint.${status}`) && (
          <p className="mt-1 text-sm">{t(`hint.${status}`)}</p>
        )}
        {status === "signedOut" && (
          <Link
            href={{ pathname: "/login", query: { expired: "1" } }}
            className="mt-2 inline-block font-bold underline underline-offset-4"
          >
            {t("signIn")}
          </Link>
        )}
      </div>
    </section>
  );
}

/** The photo is large: comparing it with the face is the real check. */
function Person({
  student,
  children,
}: {
  student: GateStudent;
  children?: React.ReactNode;
}) {
  return (
    <div className="mt-3 flex items-center gap-4">
      <Face student={student} className="size-28 rounded-2xl text-3xl sm:size-36" />
      <div className="min-w-0">
        <p className="text-xl leading-tight font-bold wrap-break-word sm:text-2xl">
          {student.name}
        </p>
        <p className="mt-1 opacity-85">
          {student.className} · {student.matricule}
        </p>
        {children}
      </div>
    </div>
  );
}
