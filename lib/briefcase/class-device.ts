"use client";

import { useSyncExternalStore } from "react";
import {
  type ClassLesson,
  type ClassPlan,
  lessonAt,
  type Presence,
  type RollEntry,
} from "./class-rules";

/*
 * What this device keeps of the class mode: the lessons to come with their
 * pupils, and where each lesson stands. One set per account. The keys start
 * like those of the briefcase: signing out erases them with it.
 */

const PREFIX = "briefcase:";
const planKey = (user: string) => `${PREFIX}classes:${user}`;
const stateKey = (user: string) => `${PREFIX}class:${user}`;
/** Lessons are forgotten after this long, unless something still waits. */
const FORGET_AFTER = 7 * 86_400_000;

export type KeptRoll = {
  pupils: RollEntry[];
  takenAt: string;
  state: "waiting" | "sent" | "refused";
  error?: string;
};
/** Where a lesson stands on this device. */
export type ClassState = {
  classId: string;
  className: string;
  subjectId: string;
  date: string;
  startTime: string;
  presence?: Presence;
  /** First and last pages shown to the class, and the one on screen. */
  from?: number;
  to?: number;
  page?: number;
  /** Ticks not saved yet. */
  draft?: RollEntry[];
  roll?: KeptRoll;
  /** Stands for the lesson book session until the server knows it. */
  clientId?: string;
  /** What the app wrote under "what was done". */
  auto?: string;
  /** Signed here. The lesson book says whether it has left. */
  signed?: boolean;
};
type States = Record<string, ClassState>;

const listeners = new Set<() => void>();
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const parse = <T,>(text: string | null, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};
/** False when the device has no room, or keeps nothing. */
function write(key: string, value: unknown): boolean {
  let kept = true;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    kept = false;
  }
  for (const listener of listeners) listener();
  return kept;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

const statesOf = (user: string) => parse<States>(read(stateKey(user)), {});
export const readState = (user: string, key: string): ClassState | undefined =>
  statesOf(user)[key];

const useText = (key: string | null) =>
  useSyncExternalStore(
    subscribe,
    () => key && read(key),
    () => null
  );
export const useClassState = (user: string, key: string) =>
  parse<States>(useText(stateKey(user)), {})[key];
export const useClassPlan = (user: string | null) =>
  parse<ClassPlan | null>(useText(user && planKey(user)), null);
export const useWaitingRolls = (user: string) =>
  Object.values(parse<States>(useText(stateKey(user)), {})).filter(
    (s) => s.roll?.state === "waiting"
  ).length;

export const readPlan = (user: string) =>
  parse<ClassPlan | null>(read(planKey(user)), null);
export const writePlan = (plan: ClassPlan) => write(planKey(plan.userId), plan);

/** Notes where a lesson stands. */
export function saveState(
  user: string,
  lesson: Pick<ClassLesson, "key" | "classId" | "className" | "subjectId" | "date" | "startTime">,
  patch: Partial<ClassState>
): boolean {
  const { key, classId, className, subjectId, date, startTime } = lesson;
  const oldest = Date.now() - FORGET_AFTER;
  const states = Object.fromEntries(
    Object.entries(statesOf(user)).filter(
      ([, s]) => Date.parse(s.date) > oldest || s.roll?.state === "waiting"
    )
  );
  return write(stateKey(user), {
    ...states,
    [key]: { ...states[key], classId, className, subjectId, date, startTime, ...patch },
  });
}

/** Roll calls not sent yet, all accounts of this device. */
export function waitingRollCount(): number {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}class:`))
      .flatMap((k) => Object.values(parse<States>(read(k), {})))
      .filter((s) => s.roll?.state === "waiting").length;
  } catch {
    return 0;
  }
}

/** Sends the roll calls that wait. Returns those the server refused. */
export async function flushRolls(user: string): Promise<ClassState[]> {
  const run = async () => {
    const refused: ClassState[] = [];
    for (const [key, state] of Object.entries(statesOf(user))) {
      const { roll } = state;
      if (roll?.state !== "waiting") continue;
      const result = await post(user, state, roll);
      if (!result) break;
      const now = readState(user, key);
      // Changed again meanwhile: that one is on its way.
      if (now?.roll?.takenAt !== roll.takenAt) continue;
      const next: KeptRoll = result.error
        ? { ...roll, state: "refused", error: result.error }
        : { ...roll, state: "sent" };
      write(stateKey(user), {
        ...statesOf(user),
        [key]: { ...now, roll: next },
      });
      if (result.error) refused.push({ ...now, roll: next });
    }
    return refused;
  };
  // One tab at a time.
  return navigator.locks
    ? navigator.locks.request(`${PREFIX}rolls`, run)
    : run();
}

/** Null when it has to wait: no network, signed out, or the server is down. */
async function post(
  user: string,
  state: ClassState,
  roll: KeptRoll
): Promise<{ error?: string } | null> {
  try {
    const response = await fetch("/api/briefcase/roll-call", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Briefcase-User": user },
      body: JSON.stringify({
        class_id: state.classId,
        subject_id: state.subjectId,
        date: state.date,
        at: state.startTime,
        entries: roll.pupils.map((p) => ({
          student_id: p.id,
          absent: p.absent,
          late: p.late,
          justified: p.justified,
          justification: p.justification || undefined,
        })),
        takenAt: roll.takenAt,
        sentAt: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401 || response.status >= 500) return null;
    if (!response.ok) return { error: "invalid" };
    return (await response.json()) as { error?: string };
  } catch {
    return null;
  }
}

/** The lesson under way, for a scan the server has not answered yet. */
export function currentLesson(user: string, now = new Date()) {
  const plan = readPlan(user);
  return plan && lessonAt(plan.lessons, now, plan.earlyMinutes);
}

/** Notes what a check-in gave, so that the class mode can show it. */
export function savePresence(
  user: string,
  lesson: { classId: string; date: string; startTime: string },
  presence: Presence
) {
  const known = readPlan(user)?.lessons.find(
    (l) =>
      l.classId === lesson.classId &&
      l.date === lesson.date &&
      l.startTime === lesson.startTime
  );
  if (known) saveState(user, known, { presence });
}
