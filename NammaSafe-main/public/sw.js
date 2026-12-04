const cacheName = "nammasafe-public-v1";
const offline = "/offline.html";
const publicAssets = new Set([
  offline,
  "/manifest.webmanifest",
  "/icons/nammasafe-192.png",
  "/icons/nammasafe-512.png",
]);
const immutableAsset = /^\/assets\/[\w.-]+-[\w-]{8,}\.(?:css|js|woff2|png|webp)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.add(offline)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("nammasafe-public-") && name !== cacheName)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(offline)));
    return;
  }
  if (url.search || (!publicAssets.has(url.pathname) && !immutableAsset.test(url.pathname))) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (
        response.ok &&
        response.type === "basic" &&
        !/(?:private|no-store)/i.test(response.headers.get("Cache-Control") || "")
      ) {
        await cache.put(request, response.clone());
      }
      return response;
    })(),
  );
});
