/* TRADUCTOR-VOZ 1.3 — almacena únicamente la interfaz local. */
const CACHE_PREFIX = "traductor-voz-v";
const CACHE_NAME = CACHE_PREFIX + "1.3";
const SCOPE = self.registration.scope;
const HOME = new URL("index.html", SCOPE).href;
const ASSETS = ["index.html", "app.js", "manifest.json", "icon-192.png", "icon-512.png", "icon-maskable.png"]
  .map(path => new URL(path, SCOPE).href);
const STATIC = new Set(ASSETS);

self.addEventListener("install", event => {
  // No saltar la espera automáticamente: evita mezclar versiones en pestañas abiertas.
  event.waitUntil(caches.open(CACHE_NAME).then(cache =>
    cache.addAll(ASSETS.map(url => new Request(url, { cache: "reload" })))
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  // Las peticiones externas y las que no son GET pasan directamente a la red.
  if (request.method !== "GET" || !url.href.startsWith(SCOPE)) return;
  if (request.mode === "navigate" && (url.pathname === new URL(SCOPE).pathname || url.pathname === new URL(HOME).pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(HOME)) || fetch(request);
    })());
    return;
  }
  if (STATIC.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
