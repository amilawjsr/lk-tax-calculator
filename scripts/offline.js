/* Lets the site open without the internet. Written into sw.js by after-build.mjs. It keeps the site's own files and nothing about you. */
const NAME = "__NAME__";
const HOME = "__HOME__";
const FILES = ["__FILES__"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      // Other sites can share this address, so only our own old copies go. One before this is kept for pages still open
      .then((all) => Promise.all(all.filter((k) => k.startsWith("lk-tax-") && k !== NAME).slice(0, -1).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);
self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(HOME)) return;
  // The page itself comes fresh when it can, so figures stay current
  if (request.mode === "navigate") {
    if (url.pathname !== HOME) return;
    e.respondWith(
      fetch(request).then((r) => {
        if (r.ok) {
          const copy = r.clone();
          e.waitUntil(caches.open(NAME).then((c) => c.put(HOME, copy)));
        }
        return r;
      }).catch(() => caches.match(HOME))
    );
    return;
  }
  // Every other file has its version in its name, so a kept copy is never out of date
  if (url.pathname.includes("/_next/static/")) e.respondWith(caches.match(request).then((r) => r ?? fetch(request)));
});
