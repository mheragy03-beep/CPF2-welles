/* Service worker: network-first for data and pages so new well data is
   never trapped behind an old cache; cache is only an offline fallback. */
const CACHE = "cpf2-wells-v50";
const SHELL = ["./", "index.html", "styles.css?v=50", "app.js?v=50",
               "manifest.webmanifest", "icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  const isData = url.pathname.endsWith("data.json");
  const isPage = e.request.mode === "navigate";
  const isShellCode = /\/(app\.js|styles\.css|index\.html)$/.test(url.pathname);
  if (isData || isPage || isShellCode) {
    // Network first: always try fresh data/page, fall back to cache offline.
    const cacheKey = isPage ? "index.html" : isData ? "data.json" : e.request;
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(cacheKey, copy));
          return res;
        })
        .catch(() => caches.match(cacheKey))
    );
    return;
  }
  // Static shell: stale-while-revalidate.
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const network = fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
