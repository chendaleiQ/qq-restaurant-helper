const prefix = "qq-rest-helper-",
  key = prefix + "v3-__BUILD__";
const files = [
  "./",
  "./index.html",
  "./data/official-data.json",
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
  const { pathname } = new URL(req.url);
  if (pathname.includes("/api/")) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope))
    return;
  const navigation = req.mode === "navigate";
  const cache = caches.open(key);
  const data = pathname.endsWith("/data/official-data.json");
  const remote = fetch(req, data ? { cache: "no-cache" } : {}).then(
    async (response) => {
      if (data && (!response.ok || response.redirected))
        throw Error("数据请求失败");
      if (response.ok && !response.redirected)
        await (
          await cache
        )
          .put(navigation ? "./" : req, response.clone())
          .catch(() => {});
      return response;
    },
  );
  event.waitUntil(
    remote.then(
      () => {},
      () => {},
    ),
  );
  event.respondWith(
    (async () => {
      const local = await cache;
      if (data)
        return remote.catch(async () => {
          const cached = await local.match(req);
          if (!cached) return Response.error();
          const headers = new Headers(cached.headers);
          headers.set("X-Data-Source", "cache");
          return new Response(cached.body, { headers });
        });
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
