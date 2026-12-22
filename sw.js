const CACHE = "caixa-da-turma-v3";
const CORE = ["./", "index.html", "styles.css?v=3", "app.js?v=3", "manifest.webmanifest", "pronto.json",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
// Só apaga caches deste app: outros PWAs dividem o mesmo domínio github.io.
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("caixa-da-turma-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const c = res.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(req, c))); }
    return res;
  }).catch(async () => (await caches.match(req)) ||
    (req.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
