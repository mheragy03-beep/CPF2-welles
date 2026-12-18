/* Service worker: network-first for data and pages so new well data is
   never trapped behind an old cache; cache is only an offline fallback. */
const CACHE = "cpf2-wells-v17";
const SHELL = ["./", "index.html", "styles.css", "app.js",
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
  if (isData || isPage) {
    // Network first: always try fresh data/page, fall back to cache offline.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(isPage ? "index.html" : "data.json", copy));
          return res;
        })
        .catch(() => caches.match(isPage ? "index.html" : "data.json"))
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
