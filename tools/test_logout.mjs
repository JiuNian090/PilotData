/**
 * 退出登录清缓存回归（阶段2 安全第一条）：不启浏览器，用 vm 造最小环境。
 *
 * 覆盖：
 *   1. 直接打开 ?logout=1：本机台账缓存、同步标记、离线页面缓存全部清掉
 *   2. SZBoot.logout()：同上，且返回 Promise 不抛错
 *   3. 正常进入（无 logout）：已缓存的数据不被误清（防止「一打开就清空」）
 *   4. 浏览器不支持 Cache Storage：logout 仍能安全返回
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOT = fs.readFileSync(path.join(ROOT, "web/assets/boot.js"), "utf8");

const DATA = JSON.stringify({ people: [{ name: "张三" }], meta: { today: "2026-12-06" } });
const SRC = JSON.stringify({ kind: "cloud", name: "台账", at: "2026-12-04T19:00:00.000Z", fetchedAt: "2026-12-04T19:00:00.000Z" });

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

function makeEnv(opts) {
  const store = new Map();
  const session = new Map();
  const deleted = [];
  const ctx = {
    console,
    URLSearchParams,
    Date,
    JSON,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    sessionStorage: {
      getItem: (k) => (session.has(k) ? session.get(k) : null),
      setItem: (k, v) => session.set(k, v),
      removeItem: (k) => session.delete(k),
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    location: {
      protocol: "file:",
      search: opts.search || "",
      reload: () => {},
      replace: () => {},
      href: "",
    },
    document: {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
      body: { appendChild: () => {} },
      createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, addEventListener() {} }),
      getElementById: () => null,
    },
    fetch: () => Promise.reject(new Error("offline")),
  };
  if (opts.caches !== false) {
    ctx.caches = {
      keys: () => Promise.resolve(["szw5-pages-v1", "szw5-assets-v1"]),
      delete: (k) => { deleted.push(k); return Promise.resolve(true); },
    };
  }
  ctx.globalThis = ctx;
  ctx.SZIngest = { run: () => ({ ok: true, tables: {} }) };
  ctx.SZEngine = { computeEngine: () => ({ people: [{ name: "张三" }], meta: { today: "2026-12-06" } }) };
  // 预置「上一个人留下的数据」
  store.set("szw5_data_v1", DATA);
  store.set("szw5_data_src_v1", SRC);
  store.set("szw5_import_report_v1", "{}");
  session.set("szw5_synced_at", "2026-12-06T01:00:00.000Z");
  vm.createContext(ctx);
  vm.runInContext(BOOT, ctx, { filename: "boot.js" });
  return { ctx, store, session, deleted };
}

/* 1. ?logout=1：boot 载入即清干净 */
{
  const env = makeEnv({ search: "?logout=1" });
  await new Promise((r) => setTimeout(r, 10)); // 等 purgeCaches 的 Promise 落地
  ok(!env.store.has("szw5_data_v1"), "logout=1：本机台账缓存已清");
  ok(!env.store.has("szw5_data_src_v1"), "logout=1：数据源记录已清");
  ok(!env.store.has("szw5_import_report_v1"), "logout=1：导入报告已清");
  ok(!env.session.has("szw5_synced_at"), "logout=1：同步标记已清");
  ok(env.deleted.length === 2, "logout=1：离线页面缓存两个都删了");
}

/* 2. SZBoot.logout()：按钮走的口子，同上 */
{
  const env = makeEnv({ search: "?entry=cloud" });
  ok(env.store.has("szw5_data_v1"), "logout()：清之前缓存还在（前置条件）");
  await env.ctx.SZBoot.logout();
  ok(!env.store.has("szw5_data_v1") && !env.store.has("szw5_data_src_v1"), "logout()：本机缓存与数据源记录已清");
  ok(!env.session.has("szw5_synced_at"), "logout()：同步标记已清");
  ok(env.deleted.length === 2, "logout()：离线页面缓存已删");
}

/* 3. 正常进入：不误清 */
{
  const env = makeEnv({ search: "?entry=cloud" });
  ok(env.store.has("szw5_data_v1"), "正常进入：缓存保留（不会一打开就清空）");
  ok(env.session.has("szw5_synced_at"), "正常进入：同步标记保留");
  ok(env.deleted.length === 0, "正常进入：没动离线缓存");
  ok(env.ctx.SZBoot.hasData() === true, "正常进入：SZBoot.hasData 仍为真");
}

/* 4. 无 Cache Storage：安全返回 */
{
  const env = makeEnv({ search: "?entry=cloud", caches: false });
  let threw = false;
  try { await env.ctx.SZBoot.logout(); } catch (e) { threw = true; }
  ok(!threw, "无 Cache Storage：logout 不抛错");
  ok(!env.store.has("szw5_data_v1"), "无 Cache Storage：本机缓存仍然清掉");
}

console.log(fail === 0 ? "\nPASS 退出登录清缓存用例全部通过" : `\nFAIL ${fail} 项未通过`);
process.exit(fail === 0 ? 0 : 1);
