/**
 * Service Worker 外壳回归：预缓存清单与 index.html 对齐，离线兜底不再拿 HTML 冒充脚本。
 *
 * 覆盖：
 *   1. 静态：SHELL 里每个文件都存在；index.html 引用的每个本地资源都在 SHELL 里；
 *      theme.css 必须在（审计 L55 点名的漏项）
 *   2. install：逐个 add（某个 404 不会整批失败）
 *   3. fetch 401：清空缓存
 *   4. 离线：带 ?v= 的请求能命中不带版本的预缓存（ignoreSearch）
 *   5. 离线导航：回落 index.html
 *   6. 离线缺资源：回 504 纯文本，不回 index.html
 *   7. /api/ 与 data/build/data.js 完全不进 SW
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const SW = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

/* ---------- 1. 静态：清单与页面引用对齐 ---------- */
const shellBlock = SW.slice(SW.indexOf("const SHELL = ["), SW.indexOf("];", SW.indexOf("const SHELL = [")));
const SHELL = [...shellBlock.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const toDisk = (u) => (u === "./" ? "index.html" : u.replace(/^\.\//, ""));

ok(SHELL.length >= 40, "SHELL 至少 40 项（实得 " + SHELL.length + "）");
ok(SHELL.includes("./assets/theme.css"), "SHELL 含 theme.css（审计 L55 的漏项）");
const missingFiles = SHELL.filter((u) => !fs.existsSync(path.join(WEB, toDisk(u))));
ok(missingFiles.length === 0, "SHELL 里的文件都在磁盘上" + (missingFiles.length ? "，缺：" + missingFiles.join(",") : ""));

const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
const refs = [...html.matchAll(/(?:src|href)="(\.\/[^"?]+)(?:\?[^"]*)?"/g)].map((m) => m[1]);
const shellSet = new Set(SHELL.map((u) => u.replace(/^\.\//, "")));
const notInShell = [...new Set(refs)]
  .map((u) => u.replace(/^\.\//, ""))
  .filter((u) => u !== "../data/build/data.js" && !shellSet.has(u));
ok(notInShell.length === 0, "index.html 引用的本地资源都在 SHELL 里" + (notInShell.length ? "，缺：" + notInShell.join(",") : ""));
ok(!SHELL.some((u) => /data\/build\/data\.js/.test(u)), "SHELL 不收数据文件 data.js");

/* ---------- 2~7. 运行时：vm 里模拟 install / fetch ---------- */
class MockResponse {
  constructor(body, init = {}) {
    this.body = body;
    this.status = init.status || 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.headers = new Map(Object.entries(init.headers || {}));
    this.cloned = false;
  }
  clone() { this.cloned = true; return this; }
}

const CACHE_NAME = (SW.match(/const CACHE = "([^"]+)"/) || [])[1];
const assetRes = new MockResponse("JS", { status: 200 });
const indexRes = new MockResponse("HTML", { status: 200 });

function makeEnv(opts) {
  const handlers = {};
  const calls = { add: [], delete: [], match: [], fetch: [], respondWith: [] };
  const store = new Map();
  const ctx = {
    console,
    URL,
    Response: MockResponse,
    Promise,
    self: {
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() },
    },
    location: { origin: "https://ledger.example" },
    caches: {
      keys: () => Promise.resolve([CACHE_NAME]),
      delete: (k) => { calls.delete.push(k); store.delete(k); return Promise.resolve(true); },
      open: (k) => Promise.resolve({
        add: (u) => { calls.add.push(u); return Promise.resolve(); },
        put: () => Promise.resolve(),
      }),
      match: (req, o) => {
        calls.match.push({ url: typeof req === "string" ? req : req.url, ignoreSearch: !!(o && o.ignoreSearch) });
        if (typeof req === "string") return Promise.resolve(req === "./index.html" ? indexRes : undefined);
        const u = req.url;
        if (u.includes("engine.js") && o && o.ignoreSearch) return Promise.resolve(assetRes);
        if (u.includes("index.html")) return Promise.resolve(indexRes);
        return Promise.resolve(undefined);
      },
    },
    fetch: (req) => {
      calls.fetch.push(req.url);
      if (opts.offline) return Promise.reject(new Error("offline"));
      if (opts.status === 401) return Promise.resolve(new MockResponse("login", { status: 401 }));
      return Promise.resolve(new MockResponse("net", { status: 200 }));
    },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SW, ctx, { filename: "sw.js" });
  return { handlers, calls, ctx };
}

/* 2. install：逐个 add */
{
  const env = makeEnv({});
  const ev = { waitUntil: (p) => p };
  await env.handlers.install(ev);
  ok(env.calls.add.length === SHELL.length, "install 逐个 add 了 " + SHELL.length + " 项（实得 " + env.calls.add.length + "）");
  ok(env.calls.add.includes("./assets/theme.css"), "install 收进了 theme.css");
}

/* 3. 401：清缓存 */
{
  const env = makeEnv({ status: 401 });
  let res;
  const ev = { request: { url: "https://ledger.example/assets/engine.js?v=1", method: "GET" }, respondWith: (p) => { res = p; } };
  env.handlers.fetch(ev);
  const r = await res;
  ok(r.status === 401, "401 原样返回");
  ok(env.calls.delete.includes(CACHE_NAME), "401 时清掉整个外壳缓存");
}

/* 4. 离线：带 ?v= 命中不带版本的预缓存 */
{
  const env = makeEnv({ offline: true });
  let p;
  env.handlers.fetch({ request: { url: "https://ledger.example/assets/engine.js?v=20261231q", method: "GET", mode: "no-cors" }, respondWith: (x) => { p = x; } });
  const r = await p;
  ok(r === assetRes, "离线 engine.js?v=… 命中预缓存的 engine.js（ignoreSearch）");
  ok(env.calls.match.some((m) => m.ignoreSearch), "匹配时用了 ignoreSearch");
}

/* 5. 离线导航：回 index.html */
{
  const env = makeEnv({ offline: true });
  let p;
  env.handlers.fetch({ request: { url: "https://ledger.example/", method: "GET", mode: "navigate" }, respondWith: (x) => { p = x; } });
  const r = await p;
  ok(r === indexRes, "离线导航回落 index.html");
}

/* 6. 离线缺资源：回 504 纯文本 */
{
  const env = makeEnv({ offline: true });
  let p;
  env.handlers.fetch({ request: { url: "https://ledger.example/assets/not-cached.js?v=1", method: "GET", mode: "no-cors" }, respondWith: (x) => { p = x; } });
  const r = await p;
  ok(r.status === 504, "离线缺资源返回 504（实得 " + r.status + "）");
  ok((r.headers.get && r.headers.get("Content-Type") || "").includes("text/plain"), "504 是纯文本，不是 HTML");
  ok(!/HTML/.test(String(r.body)), "504 不拿 index.html 冒充脚本");
}

/* 7. /api/ 与 data.js 不经过 SW */
{
  const env = makeEnv({});
  for (const url of ["https://ledger.example/api/ledger", "https://ledger.example/data/build/data.js"]) {
    let called = false;
    env.handlers.fetch({ request: { url, method: "GET", mode: "no-cors" }, respondWith: () => { called = true; } });
    ok(!called, url.replace("https://ledger.example", "") + " 不进 SW 处理");
  }
  ok(env.calls.fetch.length === 0, "以上请求没被 SW 主动 fetch");
}

console.log("");
console.log(fail === 0 ? "RESULT: PASS" : "RESULT: FAIL " + fail + " 项");
process.exit(fail === 0 ? 0 : 1);
