// JR记账 PWA Service Worker — 本地缓存静态资源，实现 iPhone 桌面图标秒开
const CACHE_NAME = "jr-ledger-static-v1";
const APP_SHELL_URLS = ["/", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // 只缓存同源静态资源与页面，绝不拦截 Supabase 等跨域 API 请求
  if (url.origin !== self.location.origin) return;

  // Next.js 带内容哈希的静态资源（/_next/static/*）：缓存优先，0ms 秒开
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 页面导航与 manifest/图标：Stale-While-Revalidate（先秒出本地缓存，后台静默拉取新版更新缓存）
  if (req.mode === "navigate" || APP_SHELL_URLS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res && res.status === 200) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);

          return cached || networkPromise;
        })
      )
    );
  }
});
