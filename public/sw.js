const prefix = "qq-rest-helper-",
  key = prefix + "v1-__BUILD__";
const files = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "__ASSETS__",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      await cache.addAll(
        files.map(
          (f) =>
            new Request(new URL(f, self.registration.scope), {
              cache: "reload",
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((k) => k.startsWith(prefix) && k !== key)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope))
    return;
  const navigation = req.mode === "navigate";
  const cache = caches.open(key);
  const remote = fetch(req).then(async (response) => {
    if (response.ok && !response.redirected)
      await (
        await cache
      )
        .put(navigation ? "./" : req, response.clone())
        .catch(() => {});
    return response;
  });
  event.waitUntil(
    remote.then(
      () => {},
      () => {},
    ),
  );
  event.respondWith(
    (async () => {
      const local = await cache;
      if (navigation)
        return remote.catch(
          async () =>
            (await local.match("./")) ||
            (await local.match("./index.html")) ||
            Response.error(),
        );
      return (await local.match(req)) || remote;
    })(),
  );
});
