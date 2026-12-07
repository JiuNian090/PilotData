/**
 * boot.js 云端刷新逻辑回归：不启浏览器，用 vm 造一个最小环境。
 *
 * 覆盖：
 *   1. 手动刷新：云端 at 变了 → 写缓存 + 整页重开
 *   2. 手动刷新：云端没变 → 不重开，返回 changed:false（页面给“已是最新”提示）
 *   3. 自动轮询：1 小时定时器到点发现新 at → 写缓存 + 重开
 *   4. 本地 Excel 模式（entry=local）：不轮询、刷新直接拒绝
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOT = fs.readFileSync(path.join(ROOT, "web/assets/boot.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

function makeEnv(opts) {
  const store = new Map();
  const fetchCalls = [];
  let reloads = 0;
  let interval = null;
  const payload = { at: opts.at || "2026-12-04T20:00:00.000Z", doc: "飞行员台账", sheets: [{}] };
  const ctx = {
    console,
    URLSearchParams,
    Date,
    JSON,
    setTimeout,
    clearTimeout,
    setInterval: (fn, ms) => { interval = { fn, ms }; return 1; },
    clearInterval: () => {},
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    location: {
      protocol: "https:",
      search: opts.entry ? "?entry=" + opts.entry : "?entry=cloud",
      reload: () => { reloads++; },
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
    fetch: (url) => {
      fetchCalls.push(String(url));
      return Promise.resolve({
        status: 200,
        ok: true,
        headers: { get: () => null },
        json: () => Promise.resolve(payload),
      });
    },
  };
  ctx.globalThis = ctx;
  if (opts.seed === "cloud") {
    store.set("szw5_data_v1", JSON.stringify({ people: [{ name: "张三" }], meta: {} }));
    store.set(
      "szw5_data_src_v1",
      JSON.stringify({ kind: "cloud", name: "台账", at: opts.cachedAt || "2026-12-04T19:00:00.000Z", fetchedAt: new Date().toISOString() })
    );
  }
  ctx.SZIngest = { run: () => ({ ok: true, tables: {} }) };
  ctx.SZEngine = { computeEngine: () => ({ people: [{ name: "张三" }], meta: {} }) };
  vm.createContext(ctx);
  vm.runInContext(BOOT, ctx, { filename: "boot.js" });
  return { ctx, store, fetchCalls, payload, reloads: () => reloads, interval: () => interval };
}

/* 1. 手动刷新：有变化 → 重开 */
{
  const env = makeEnv({ seed: "cloud", cachedAt: "2026-12-04T19:00:00.000Z", at: "2026-12-04T20:30:00.000Z" });
  const r = await env.ctx.SZBoot.refresh();
  ok(r && r.ok && r.changed === true, "手动刷新：检测到新快照");
  ok(env.reloads() === 1, "手动刷新：整页重开一次");
  const src = JSON.parse(env.store.get("szw5_data_src_v1"));
  ok(src.at === "2026-12-04T20:30:00.000Z", "手动刷新：缓存里的 at 已更新");
  ok(JSON.parse(env.store.get("szw5_data_v1")).people.length === 1, "手动刷新：数据已写入缓存");
}

/* 2. 手动刷新：没变化 → 不重开 */
{
  const env = makeEnv({ seed: "cloud", cachedAt: "2026-12-04T20:00:00.000Z", at: "2026-12-04T20:00:00.000Z" });
  const r = await env.ctx.SZBoot.refresh();
  ok(r && r.ok && r.changed === false, "手动刷新：无变化返回 changed:false");
  ok(env.reloads() === 0, "手动刷新：无变化不重开");
}

/* 3. 自动轮询：定时器到点检查，发现新 at 就重开 */
{
  const env = makeEnv({ seed: "cloud", cachedAt: "2026-12-04T19:00:00.000Z", at: "2026-12-04T19:00:00.000Z" });
  ok(env.interval() && env.interval().ms === 3600000, "自动同步：注册了 1 小时定时器");
  env.payload.at = "2026-12-04T21:00:00.000Z";
  env.interval().fn();
  await new Promise((r) => setTimeout(r, 30));
  ok(env.reloads() >= 1, "自动同步：发现新快照后重开页面");
  ok(JSON.parse(env.store.get("szw5_data_src_v1")).at === "2026-12-04T21:00:00.000Z", "自动同步：缓存 at 已更新");
}

/* 4. 本地 Excel 模式：不轮询、刷新被拒 */
{
  const env = makeEnv({ seed: "cloud", entry: "local", cachedAt: "2026-12-04T19:00:00.000Z" });
  const r = await env.ctx.SZBoot.refresh();
  ok(r && r.ok === false && r.reason === "not-cloud", "本地模式：刷新返回 not-cloud");
  ok(!env.interval(), "本地模式：不注册自动轮询");
}

console.log(fail === 0 ? "\nPASS 云端刷新/自动同步用例全部通过" : `\nFAIL ${fail} 项未通过`);
process.exit(fail === 0 ? 0 : 1);
