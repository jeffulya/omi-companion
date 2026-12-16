// Keeps the app itself (never conversations) available offline.
const CACHE = "omi-app-1";
const FILES = ["./", "index.html", "style.css", "app.js", "config.js", "search.js", "store.js", "dropbox.js", "demo.js", "manifest.webmanifest", "icon.png"];
addEventListener("install", e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && !u.search) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }))));
});
