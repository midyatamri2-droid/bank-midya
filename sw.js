const CACHE_NAME = "bank-midya-offline-v77";
const APP_FILES = ["./", "./index.html", "./styles.css", "./app.js", "./ai-config.js", "./manifest.webmanifest", "./shop.html", "./subscription.html", "./game.html", "./E46F3B38-45EC-4E42-A94F-80A042E26574.png", "./bankmidya-icon.svg", "./standard-bearing-sizes.json", "./oil-seal-sizes.csv"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const urls = APP_FILES.map(path => new URL(path, self.registration.scope).toString());
    // Cache the files that actually exist. Missing optional data files must not
    // abort installation of the entire offline app shell.
    await Promise.all(urls.map(async url => {
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (response.ok) await cache.put(url, response);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("bank-midya-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never serve or store the worker script through its own runtime cache.
  if (url.pathname.endsWith("/sw.js")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cacheKey = new URL(url.pathname, self.registration.scope).toString();
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(cacheKey, response.clone());
        return response;
      } catch (_) {
        const cached = await cache.match(cacheKey) || await cache.match(request, { ignoreSearch: true });
        const isAppHome = url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
        return cached || (isAppHome
          ? (await cache.match(new URL("./index.html", self.registration.scope).toString())) || Response.error()
          : Response.error());
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return Response.error();
    }
  })());
});
