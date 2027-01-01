const CACHE_NAME = "bank-midya-offline-v115";
const APP_FILES = ["./", "./index.html", "./market.html", "./styles.css", "./app.js", "./ai-config.js", "./manifest.webmanifest", "./shop.html", "./subscription.html", "./game.html", "./bankmidya-icon.svg", "./standard-bearing-sizes.json", "./oil-seal-sizes.csv", "./profile.html", "./profile-demo.html", "./academy.html", "./account-auth.js", "./vault.html"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const urls = APP_FILES.map(path => new URL(path, self.registration.scope).toString());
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
  if (url.origin !== self.location.origin || url.pathname.endsWith("/sw.js")) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cacheKey = new URL(url.pathname, self.registration.scope).toString();
    try {
      // Always try the live GitHub Pages file first; cached copy is offline fallback only.
      const response = await fetch(request, { cache: "no-store" });
      if (response.ok) await cache.put(cacheKey, response.clone());
      return response;
    } catch (_) {
      const cached = await cache.match(cacheKey) || await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === "navigate") {
        const isHome = url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
        if (isHome) return (await cache.match(new URL("./index.html", self.registration.scope).toString())) || Response.error();
      }
      return Response.error();
    }
  })());
});
