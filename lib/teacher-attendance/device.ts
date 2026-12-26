"use client";

import { useSyncExternalStore } from "react";
import { keepPage } from "@/lib/lesson-book/device";
import type { CheckInAnswer, Scan } from "./types";

/*
 * What this device keeps to check in: a key of its own, the last account that
 * used it, and the scans that still have to be sent.
 */

const PREFIX = "check-in:";
const DEVICE = "teacher-device";
const LAST_USER = `${PREFIX}user`;
const boxKey = (user: string) => `${PREFIX}box:${user}`;
const CACHE = "lymankong-check-in";

type Kept = Omit<Scan, "sentAt">;

const listeners = new Set<() => void>();
const memory = new Map<string, string>();
const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
};
/** False when it could only be kept until the page is closed. */
function write(key: string, value: string | null): boolean {
  let kept = true;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    kept = false;
    if (value === null) memory.delete(key);
    else memory.set(key, value);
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
function boxOf(user: string): Kept[] {
  try {
    const list: unknown = JSON.parse(read(boxKey(user)) ?? "[]");
    return Array.isArray(list) ? (list as Kept[]) : [];
  } catch {
    return [];
  }
}
const writeBox = (user: string, box: Kept[]) =>
  write(boxKey(user), box.length ? JSON.stringify(box) : null);

/** Tells this phone from another. It says nothing about its owner, and stays
 *  when they sign out: it is still the same phone. */
function deviceKey(): string {
  const known = read(DEVICE);
  if (known) return known;
  const key = crypto.randomUUID();
  write(DEVICE, key);
  return key;
}

export const useWaitingScans = (user: string | null) =>
  useSyncExternalStore(
    subscribe,
    () => (user ? boxOf(user).length : 0),
    () => 0
  );
export const useLastUser = () =>
  useSyncExternalStore(
    subscribe,
    () => read(LAST_USER),
    () => null
  );
/** Scans not sent yet, all accounts of this device. */
export function waitingScanCount(): number {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}box:`))
      .reduce((sum, k) => sum + boxOf(k.slice(`${PREFIX}box:`.length)).length, 0);
  } catch {
    return 0;
  }
}
export function clearScans() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
}

export const newScan = (
  code: string,
  position: Scan["position"],
  at = new Date()
): Kept => ({
  id: crypto.randomUUID(),
  code,
  scannedAt: at.toISOString(),
  device: deviceKey(),
  position,
});

export type Sent = CheckInAnswer | { status: "offline" | "signed_out" | "error" };

export async function sendScan(user: string, scan: Kept): Promise<Sent> {
  try {
    const response = await fetch("/api/teacher-attendance/check-in", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Someone else may have signed in on this device since.
        "X-Check-In-User": user,
      },
      body: JSON.stringify({ ...scan, sentAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) return { status: "signed_out" };
    // The server is there but can't answer: worth another try later.
    if (response.status >= 500) return { status: "offline" };
    if (!response.ok) return { status: "error" };
    return (await response.json()) as CheckInAnswer;
  } catch {
    return { status: "offline" };
  }
}

export const keepScan = (user: string, scan: Kept) =>
  writeBox(user, [...boxOf(user), scan]);

/** Sends what waits, oldest first. Returns the answers. */
export async function flushScans(user: string): Promise<Sent[]> {
  const run = async () => {
    const answers: Sent[] = [];
    for (const scan of boxOf(user)) {
      const answer = await sendScan(user, scan);
      if (answer.status === "offline" || answer.status === "signed_out") break;
      writeBox(
        user,
        boxOf(user).filter((s) => s.id !== scan.id)
      );
      answers.push(answer);
    }
    return answers;
  };
  // One tab at a time.
  return navigator.locks
    ? navigator.locks.request(`${PREFIX}flush`, run)
    : run();
}

/** Gets this device ready to scan without network. */
export async function prepareCheckIn(user: string, locale: string) {
  write(LAST_USER, user);
  await keepPage(CACHE, `/${locale}/offline/check-in`);
  // iPhones read codes with a small program, downloaded only when needed: the
  // service worker keeps it once it has been.
  if (!("BarcodeDetector" in window)) {
    await navigator.serviceWorker?.ready;
    await import("jsqr");
  }
}
