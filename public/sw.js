// LYMANKONG service worker — offline shell + static asset caching.
// Deliberately does NOT cache authenticated pages/data (they must stay fresh);
// it only provides an offline fallback for navigations and caches static assets.
const CACHE = "lymankong-v11";
// Page to write the lesson book without network, put here by the app itself
// (lib/lesson-book/device.ts). It holds no personal data.
const LESSON_CACHE = "lymankong-lesson-book";
const LESSON_PAGE = /^\/([a-z]{2})\/(lesson-book|offline\/lesson-book)(\/|$)/;
// Page to check in at a lesson without network, kept the same way
// (lib/teacher-attendance/device.ts).
const CHECK_IN_CACHE = "lymankong-check-in";
const CHECK_IN_PAGE = /^\/([a-z]{2})\/(teacher-attendance|offline)\/check-in$/;
// Page to read the courses kept on the device without network, kept the same way
// (lib/briefcase/device.ts). The courses themselves are not in it.
const BRIEFCASE_CACHE = "lymankong-briefcase";
const BRIEFCASE_PAGE = /^\/([a-z]{2})\/(?:offline\/briefcase|briefcase(?:\/(?!exams)([^/]+))?)\/?$/;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest", "/icons/tile-192.png?v=3", "/icons/tile-512.png?v=3", "/logo-lycee.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE && k !== LESSON_CACHE && k !== CHECK_IN_CACHE && k !== BRIEFCASE_CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Web push: display the notification and focus/open the app on click.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        // Open pages refresh their bell at once. One on screen plays its own
        // sound, so the device's alert stays quiet.
        for (const client of clients) client.postMessage({ type: "notification" });
        return self.registration.showNotification(data.title || "LYMANKONG", {
          body: data.body || "",
          icon: "/icons/tile-192.png?v=3",
          badge: "/icons/tile-192.png?v=3",
          data: { url: data.url },
          // A silent alert may not vibrate: browsers refuse both together.
          ...(clients.some((c) => c.visibilityState === "visible")
            ? { silent: true }
            : { silent: false, vibrate: [200, 100, 200, 100, 200] }),
        });
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((clients) => {
      const existing = clients.find((c) => "focus" in c);
      if (!existing) return self.clients.openWindow(url || "/");
      return existing
        .focus()
        .then((client) => (url ? client.navigate(url) : client));
    })
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: try network, fall back to the offline page when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const lesson = url.pathname.match(LESSON_PAGE);
        const checkIn = url.pathname.match(CHECK_IN_PAGE);
        const briefcase = url.pathname.match(BRIEFCASE_PAGE);
        const page = lesson
          ? `/${lesson[1]}/offline/lesson-book`
          : checkIn
            ? `/${checkIn[1]}/offline/check-in`
            : briefcase && `/${briefcase[1]}/offline/briefcase`;
        const cached = page && (await caches.match(page));
        if (!cached) return caches.match(OFFLINE_URL);
        // Its own address: the page then starts as it was built.
        if (url.pathname === page) return cached;
        // The course that was asked for, with its class, or the lesson to give.
        const wanted = new URLSearchParams(url.search);
        if (briefcase?.[2] === "class") wanted.set("lesson", "1");
        else if (briefcase?.[2]) wanted.set("course", briefcase[2]);
        return Response.redirect(briefcase && wanted.size ? `${page}?${wanted}` : page);
      })
    );
    return;
  }

  // `next dev` reuses the same asset URLs after each change, so caching them
  // would keep serving outdated styles and scripts while developing.
  if (
    url.pathname.startsWith("/_next/") &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  ) {
    return;
  }

  // Static assets: cache-first, then network (and cache the result).
  if (
    url.pathname.startsWith("/_next/static") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo-lycee.png"
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          })
      )
    );
  }
});
