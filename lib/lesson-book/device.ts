"use client";

import { useSyncExternalStore } from "react";
import type { SessionPayload, SessionValues } from "@/lib/validation/lesson-book";
import type { SaveResult } from "./service";
import type { OfflinePlan } from "./types";

/*
 * What this device keeps of the lesson book: the sessions of the coming days,
 * the text being typed, and what still has to be sent. One set per account,
 * erased at sign-out.
 */

const PREFIX = "lesson-book:";
const planKey = (user: string) => `${PREFIX}plan:${user}`;
const boxKey = (user: string) => `${PREFIX}box:${user}`;
const typingKey = (user: string, key: string) => `${PREFIX}typing:${user}:${key}`;
const LAST_USER = `${PREFIX}user`;
const LESSON_CACHE = "lymankong-lesson-book";

type ServerVersion = Extract<SaveResult, { error: "conflict" }>["server"];
export type Waiting = {
  /** Key of the session on the lists. */
  key: string;
  label: string;
  payload: SessionPayload;
  savedAt: string;
  state: "waiting" | "conflict" | "locked" | "failed";
  server?: ServerVersion;
  /** Id of the visaed session, or name of the error. */
  detail?: string;
};
export type Typing = {
  clientId: string;
  baseVersion: number;
  values: SessionValues;
  at: string;
};

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}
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
function parse<T>(text: string | null, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

const boxOf = (user: string) => parse<Waiting[]>(read(boxKey(user)), []);
const writeBox = (user: string, box: Waiting[]) =>
  write(boxKey(user), box.length ? JSON.stringify(box) : null);

export function useWaiting(user: string): Waiting[] {
  const text = useSyncExternalStore(
    subscribe,
    () => read(boxKey(user)),
    () => null
  );
  return parse<Waiting[]>(text, []);
}
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
/** False while the server's page is shown, before the device's own data. */
export const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
export function usePlan(): OfflinePlan | null {
  const text = useSyncExternalStore(
    subscribe,
    () => {
      const user = read(LAST_USER);
      return user && read(planKey(user));
    },
    () => null
  );
  return parse<OfflinePlan | null>(text, null);
}

export const readTyping = (user: string, key: string) =>
  parse<Typing | null>(read(typingKey(user, key)), null);
export const keepTyping = (user: string, key: string, typing: Typing | null) =>
  write(typingKey(user, key), typing && JSON.stringify(typing));

/** Sessions not sent yet, all accounts of this device. */
export function waitingCount(): number {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}box:`))
      .reduce((sum, k) => sum + parse<Waiting[]>(read(k), []).length, 0);
  } catch {
    return 0;
  }
}
export function clearDevice() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
  memory.clear();
}

export type Sent = SaveResult | { error: "offline" | "signed_out" };

async function post(user: string, body: unknown): Promise<unknown> {
  try {
    const response = await fetch("/api/lesson-book/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Someone else may have signed in on this device since.
        "X-Lesson-Book-User": user,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401) return { error: "signed_out" };
    // The server is there but can't answer: keep it and try again later.
    if (!response.ok) return { error: "offline" };
    return await response.json();
  } catch {
    return { error: "offline" };
  }
}
export const send = (user: string, payload: SessionPayload) =>
  post(user, payload) as Promise<Sent>;

/** Keeps a session to send it later; it takes the place of an older one. */
export function queue(user: string, item: Omit<Waiting, "state" | "savedAt">) {
  const savedAt = new Date().toISOString();
  // The day it was signed is the day it was written, not the day it is sent.
  const payload = { ...item.payload, deviceAt: item.payload.deviceAt ?? savedAt };
  return writeBox(user, [
    ...boxOf(user).filter((w) => w.key !== item.key),
    { ...item, payload, savedAt, state: "waiting" },
  ]);
}
export const drop = (user: string, key: string) =>
  writeBox(
    user,
    boxOf(user).filter((w) => w.key !== key)
  );

/** Follows a session once the server has it, so that writing goes on from the
 *  right version even if the network leaves again. */
function follow(user: string, item: Waiting, saved: { id: string; version: number; status: "draft" | "signed" }) {
  const plan = parse<OfflinePlan | null>(read(planKey(user)), null);
  if (!plan) return;
  write(
    planKey(user),
    JSON.stringify({
      ...plan,
      sessions: plan.sessions.map((s) =>
        s.key === item.key
          ? {
              ...s,
              noteId: saved.id,
              version: saved.version,
              status: saved.status,
              values: item.payload.values,
            }
          : s
      ),
    })
  );
}

/** Sends what is waiting. Returns how many were accepted. */
export async function flush(user: string): Promise<number> {
  const run = async () => {
    let sent = 0;
    for (const item of boxOf(user).filter((w) => w.state === "waiting")) {
      const result = await send(user, item.payload);
      if ("error" in result && ["offline", "signed_out"].includes(result.error)) {
        break;
      }
      const box = boxOf(user);
      const now = box.find((w) => w.key === item.key);
      if ("ok" in result) {
        sent++;
        follow(user, item, result);
        // Written again meanwhile: the rest goes on from what was just saved.
        writeBox(
          user,
          now && now.payload.mutationId !== item.payload.mutationId
            ? box.map((w) =>
                w === now
                  ? {
                      ...w,
                      payload: {
                        ...w.payload,
                        id: result.id,
                        baseVersion: result.version,
                      },
                    }
                  : w
              )
            : box.filter((w) => w !== now)
        );
        continue;
      }
      writeBox(
        user,
        box.map((w) =>
          w !== now
            ? w
            : result.error === "conflict"
              ? { ...w, state: "conflict", server: result.server }
              : result.error === "locked"
                ? { ...w, state: "locked", detail: result.id }
                : { ...w, state: "failed", detail: result.error }
        )
      );
    }
    return sent;
  };
  // One tab at a time.
  return navigator.locks
    ? navigator.locks.request(`${PREFIX}flush`, run)
    : run();
}

/** Keep the device's version (the server's goes to the history), or drop it
 *  (it goes to the history itself). */
export async function settle(
  user: string,
  item: { payload: SessionPayload; server: ServerVersion },
  keep: "device" | "server"
): Promise<Sent | { ok: true }> {
  return keep === "device"
    ? send(user, {
        ...item.payload,
        id: item.server.id,
        baseVersion: item.server.version,
        mutationId: crypto.randomUUID(),
        overwrite: true,
      })
    : (post(user, {
        archive: item.server.id,
        values: item.payload.values,
      }) as Promise<{ ok: true }>);
}

/** Gets this device ready to work without network. */
export async function prepare(user: string, locale: string) {
  const response = await fetch(`/api/lesson-book/plan?locale=${locale}`);
  if (!response.ok) return;
  const plan = (await response.json()) as OfflinePlan;
  if (plan.userId !== user) return;
  write(LAST_USER, user);
  write(planKey(user), JSON.stringify(plan));

  await keepPage(LESSON_CACHE, `/${locale}/offline/lesson-book`);
}

/** Keeps a page on this device with everything it needs to open offline. */
export async function keepPage(cacheName: string, page: string) {
  if (!("caches" in window)) return;
  const html = await fetch(page);
  if (!html.ok || html.redirected) return;
  const cache = await caches.open(cacheName);
  const text = await html.clone().text();
  // Every script and style the page names.
  const assets = new Set(
    (text.match(/\/_next\/static\/[^"'\\\s)<>?]+(?:\?[^"'\\\s)<>]*)?/g) ?? [])
  );
  // In this cache, not the worker's: that one is emptied at each new version.
  const kept = new Set(
    (await cache.keys()).map((r) => {
      const url = new URL(r.url);
      return url.pathname + url.search;
    })
  );
  const missing = [...assets].filter((asset) => !kept.has(asset));
  // The page last: it is only there with all it needs.
  await cache.addAll(missing);
  await cache.put(page, html);
  // Files of the versions before.
  for (const url of kept) {
    if (url.startsWith("/_next/") && !assets.has(url)) await cache.delete(url);
  }
}
