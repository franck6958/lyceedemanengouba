"use client";

import { useEffect, useState } from "react";
import { keepPage } from "@/lib/lesson-book/device";
import type { Framing } from "./pictures";
import type { CourseCard, CourseKind, NextLesson, ReadingCourse } from "./types";

/*
 * What this device keeps of the briefcase: the courses to read without network,
 * and the course being added, so that a phone that closes the app to take a
 * photo loses nothing. One set per account, erased at sign-out.
 */

const DATABASE = "lymankong-briefcase";
const CACHE = "lymankong-briefcase";
const PREFIX = "briefcase:";
const LAST_USER = `${PREFIX}user`;
const planKey = (user: string) => `${PREFIX}plan:${user}`;
const progressKey = (user: string) => `${PREFIX}progress:${user}`;
const CHANGED = "briefcase:kept";

export type DraftPage = Framing & {
  id: string;
  /** What the page is taken from, to frame it again. */
  source: Blob;
  blob: Blob;
  width: number;
  height: number;
};
export type Draft = { kind: CourseKind; title: string; order: string[] };

/** A course as the device keeps it. */
export type KeptCourse = {
  course: ReadingCourse;
  pages: Blob[];
  file: Blob | null;
  /** Asked for by the teacher; the others only stay for the day ahead. */
  pinned: boolean;
};
export type KeptPlan = { date: string; lessons: NextLesson[] };

// ---------------------------------------------------------------------------
// The database of the browser
// ---------------------------------------------------------------------------

type Store = "drafts" | "draftPages" | "courses";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      for (const store of ["drafts", "draftPages", "courses"]) {
        request.result.createObjectStore(store);
      }
    };
    request.onsuccess = () => {
      // Another tab signs out: do not stand in the way.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });
}

async function run<T>(
  store: Store,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(store, mode);
      const request = work(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error);
      transaction.onerror = () => reject(transaction.error ?? request.error);
    });
  } finally {
    database.close();
  }
}

const keyOf = (user: string, id: string) => `${user}/${id}`;
/** Everything of one account. */
const rangeOf = (user: string) =>
  IDBKeyRange.bound(`${user}/`, `${user}/\uffff`);

const parse = <T,>(text: string | null, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {}
};

// ---------------------------------------------------------------------------
// The course being added
// ---------------------------------------------------------------------------

/** What was being added when the app was closed. */
export async function readDraft(
  user: string
): Promise<{ draft: Draft; pages: DraftPage[] } | null> {
  try {
    const draft = await run<Draft | undefined>("drafts", "readonly", (s) =>
      s.get(user)
    );
    if (!draft) return null;
    const stored = await run<DraftPage[]>("draftPages", "readonly", (s) =>
      s.getAll(rangeOf(user))
    );
    const byId = new Map(stored.map((p) => [p.id, p]));
    const pages = draft.order.flatMap((id) => byId.get(id) ?? []);
    return pages.length > 0 ? { draft, pages } : null;
  } catch {
    // Private browsing, or no room: adding still works, without this safety.
    return null;
  }
}
export const writeDraft = (user: string, draft: Draft) =>
  run("drafts", "readwrite", (s) => s.put(draft, user)).catch(() => {});
export const writeDraftPage = (user: string, page: DraftPage) =>
  run("draftPages", "readwrite", (s) => s.put(page, keyOf(user, page.id))).catch(
    () => {}
  );
export const dropDraftPage = (user: string, id: string) =>
  run("draftPages", "readwrite", (s) => s.delete(keyOf(user, id))).catch(() => {});
export async function clearDraft(user: string) {
  await run("drafts", "readwrite", (s) => s.delete(user)).catch(() => {});
  await run("draftPages", "readwrite", (s) => s.delete(rangeOf(user))).catch(
    () => {}
  );
}

// ---------------------------------------------------------------------------
// Courses kept to be read without network
// ---------------------------------------------------------------------------

const listKept = (user: string) =>
  run<KeptCourse[]>("courses", "readonly", (s) => s.getAll(rangeOf(user))).catch(
    () => [] as KeptCourse[]
  );
const putKept = (user: string, kept: KeptCourse) =>
  run("courses", "readwrite", (s) => s.put(kept, keyOf(user, kept.course.id)));
const changed = () => window.dispatchEvent(new Event(CHANGED));

/** The courses kept on this device; null until they have been looked up. */
export function useKept(user: string | null): KeptCourse[] | null {
  const [kept, setKept] = useState<KeptCourse[] | null>(null);
  useEffect(() => {
    let stopped = false;
    const look = async () => {
      const found = user ? await listKept(user) : [];
      if (!stopped) setKept(found);
    };
    void look();
    window.addEventListener(CHANGED, look);
    return () => {
      stopped = true;
      window.removeEventListener(CHANGED, look);
    };
  }, [user]);
  return kept;
}

async function download(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response.blob();
}

async function store(user: string, id: string, locale: string, pinned: boolean) {
  const response = await fetch(`/api/briefcase/courses/${id}?locale=${locale}`);
  if (!response.ok) throw new Error(String(response.status));
  const { userId, course } = (await response.json()) as {
    userId: string;
    course: ReadingCourse;
  };
  // Someone else has signed in on this device since.
  if (userId !== user) throw new Error("other user");
  const pages: Blob[] = [];
  for (const page of course.pages) pages.push(await download(page.src));
  const file =
    course.kind === "office"
      ? await download(`/api/briefcase/courses/${id}/file`)
      : null;
  const kept: KeptCourse = { course, pages, file, pinned };
  await putKept(user, kept);
}

/** Keeps a course until the teacher says otherwise. */
export async function keepCourse(user: string, id: string, locale: string) {
  // Asks the browser not to clear it when the phone is full.
  void navigator.storage?.persist?.().catch(() => {});
  await store(user, id, locale, true);
  changed();
}
export async function dropCourse(user: string, id: string) {
  await run("courses", "readwrite", (s) => s.delete(keyOf(user, id)));
  changed();
}

/**
 * Gets this device ready for the lessons to come: downloads their courses,
 * brings the kept ones up to date, and lets go of what is no longer needed.
 */
export async function prepareBriefcase(
  user: string,
  locale: string,
  plan: KeptPlan | null,
  courses: Pick<CourseCard, "id" | "version" | "lastPage" | "classes">[]
) {
  write(LAST_USER, user);
  write(planKey(user), plan);
  const versions = new Map(courses.map((c) => [c.id, c.version]));
  const wanted = new Set(
    (plan?.lessons ?? []).flatMap((l) => (l.course ? [l.course.id] : []))
  );
  const kept = await listKept(user);
  const cards = new Map(courses.map((c) => [c.id, c]));
  let touched = false;
  for (const entry of kept) {
    const { course, pinned } = entry;
    const card = cards.get(course.id);
    if (card && (pinned || wanted.has(course.id))) {
      // Read further on another device: only the page changes.
      const reached = { lastPage: card.lastPage, classes: card.classes };
      const known = { lastPage: course.lastPage, classes: course.classes };
      if (JSON.stringify(reached) !== JSON.stringify(known)) {
        await putKept(user, { ...entry, course: { ...course, ...reached } });
        touched = true;
      }
      continue;
    }
    await run("courses", "readwrite", (s) => s.delete(keyOf(user, course.id)));
    touched = true;
  }
  const byId = new Map(kept.map((k) => [k.course.id, k]));
  const needed = new Set([
    ...wanted,
    ...kept.filter((k) => k.pinned).map((k) => k.course.id),
  ]);
  for (const id of needed) {
    const version = versions.get(id);
    if (!version || byId.get(id)?.course.version === version) continue;
    await store(user, id, locale, byId.get(id)?.pinned ?? false);
    touched = true;
    changed();
  }
  if (touched) changed();
  await keepPage(CACHE, `/${locale}/offline/briefcase`);
}

/** Whose courses the offline page shows, and the lessons they are for. */
export function lastUser() {
  const user = read(LAST_USER);
  return {
    user,
    plan: user ? parse<KeptPlan | null>(read(planKey(user)), null) : null,
  };
}

// ---------------------------------------------------------------------------
// The page reached
// ---------------------------------------------------------------------------

type Reached = Record<string, { courseId: string; classId: string | null; page: number }>;
const reachedKey = (courseId: string, classId: string | null) =>
  `${courseId}/${classId ?? ""}`;

/** The page reached here and not sent yet. */
export const waitingPage = (user: string, courseId: string, classId: string | null) =>
  parse<Reached>(read(progressKey(user)), {})[reachedKey(courseId, classId)]?.page;

const sendPage = (body: Reached[string]) =>
  fetch("/api/briefcase/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Leaves even when the page is being closed.
    keepalive: true,
  });

/** Notes the page reached: here first, then on the server. */
export async function savePage(user: string, body: Reached[string]) {
  const key = reachedKey(body.courseId, body.classId);
  write(progressKey(user), {
    ...parse<Reached>(read(progressKey(user)), {}),
    [key]: body,
  });
  await flushPages(user, key);
  // The kept copy opens there too, once the server has it.
  const kept = await run<KeptCourse | undefined>("courses", "readonly", (s) =>
    s.get(keyOf(user, body.courseId))
  ).catch(() => undefined);
  if (!kept) return;
  const { course } = kept;
  await putKept(user, {
    ...kept,
    course: {
      ...course,
      lastPage: body.classId ? course.lastPage : body.page,
      classes: course.classes.map((c) =>
        c.id === body.classId ? { ...c, lastPage: body.page } : c
      ),
    },
  }).catch(() => {});
}
export async function flushPages(user: string, only?: string) {
  const waiting = parse<Reached>(read(progressKey(user)), {});
  for (const [key, body] of Object.entries(waiting)) {
    if (only && key !== only) continue;
    const response = await sendPage(body).catch(() => null);
    // No network, or signed out: later.
    if (!response || response.status === 401 || response.status >= 500) return;
    const now = parse<Reached>(read(progressKey(user)), {});
    // Turned again meanwhile: that one is on its way.
    if (now[key]?.page !== body.page) continue;
    delete now[key];
    write(progressKey(user), Object.keys(now).length ? now : null);
  }
}

/** Nothing of the briefcase stays for the next person. */
export async function clearBriefcase() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
  await new Promise<void>((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(DATABASE);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
