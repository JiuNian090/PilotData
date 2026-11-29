/* 只缓存“页面骨架”。人员数据从不进来：它要么来自 data/build/data.js（不发布），
   要么由使用者在浏览器里手动导入后存 localStorage。 */
const CACHE = "szc-ledger-v2026-11-29e";
const SHELL = [
  "./",
  "./index.html",
  "./assets/app.css",
  "./assets/engine.js",
  "./assets/xlsx.js",
  "./assets/boot.js",
  "./assets/app.js",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./manifest.webmanifest"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;      // 不碰第三方
  if (url.pathname.endsWith("/data/build/data.js")) return;  // 数据文件不进缓存

  // 网络优先：线上改了什么，刷新就拿到什么；断网才回落缓存
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
  );
});
