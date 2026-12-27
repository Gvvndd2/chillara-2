// Keeps the app on the device, so it opens without a connection. The version changes with every build.
// "reload" skips the browser's own cache, so a new version can never be filled with an old page.
// The first Chillara lives on the same address and clears caches named "chillara-", so this one uses "chillara2-".
const V = "chillara2-3edfb2c6cf", FILES = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-mask.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("chillara2-") && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async (c) => {
    const page = e.request.mode === "navigate", hit = await c.match(page ? "index.html" : e.request, { ignoreSearch: true });
    if (hit) return hit;
    // Another site on this address can empty the stored copy, so fill it again as soon as there is a connection.
    if (page) e.waitUntil(c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))).catch(() => {}));
    return fetch(e.request);
  }));
});
