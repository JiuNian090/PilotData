/* 只缓存“页面骨架”。人员数据从不进来：它要么来自 /api/ledger 的云端快照
   （只进 localStorage，不进 CacheStorage），要么由使用者在浏览器里手动导入后存 localStorage。 */
const CACHE = "szc-ledger-v2026-12-31b";
const SHELL = [
  "./",
  "./index.html",
  "./assets/v2.css",
  "./assets/print.css",
  "./assets/xlsx.js",
  "./assets/schema.js",
  "./assets/ingest.js",
  "./assets/identity.js",
  "./assets/lifecycle.js",
  "./assets/cycle.js",
  "./assets/db.js",
  "./assets/engine.js",
  "./assets/rules-catalog.js",
  "./assets/rules.js",
  "./assets/clauses-lite.js",
  "./assets/audit-data.js",
  "./assets/audit-kb.js",
  "./assets/audit.css",
  "./assets/views/audit.js",
  "./assets/boot.js",
  "./assets/training-lite.js",
  "./assets/training-kb.js",
  "./assets/clause-util.js",
  "./assets/training-util.js",
  "./assets/ui.js",
  "./assets/raw.js",
  "./assets/views/cockpit.js",
  "./assets/views/alerts.js",
  "./assets/views/roster.js",
  "./assets/views/channel.js",
  "./assets/views/promotion.js",
  "./assets/views/person.js",
  "./assets/views/matrix.js",
  "./assets/views/team.js",
  "./assets/views/health.js",
  "./assets/views/credential.js",
  "./assets/views/quality.js",
  "./assets/views/stage-board.js",
  "./assets/views/lifecycle.js",
  "./assets/views/cycle.js",
  "./assets/views/training.js",
  "./assets/views/events.js",
  "./assets/views/directory.js",
  "./assets/app2.js",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/favicon-32.png",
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
  if (url.pathname.startsWith("/api/")) return;    // 数据接口直连，绝不进 CacheStorage
  if (url.pathname.endsWith("/data/build/data.js")) return;  // 数据文件不进缓存

  // 网络优先：线上改了什么，刷新就拿到什么；断网才回落缓存
  e.respondWith(
    fetch(req)
      .then((res) => {
        // 被部署密码门拦下（401）：说明当前未登录，顺手清空缓存，
        // 免得断网时从缓存里翻出“外壳 + 条款库”，绕过登录。
        if (res && res.status === 401) {
          caches.delete(CACHE).catch(() => {});
          return res;
        }
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
  );
});

