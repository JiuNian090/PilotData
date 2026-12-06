/**
 * boot.js 快照重算回归：data.js 带 tables 载入后必须按“今天”重算，而不是继续用构建日。
 *
 * 覆盖：
 *   1. engine 直接吃 tables（对象），不再走 SZIngest.run（那是 wb.list 数组的入口）
 *   2. 重算后 people / meta.today 来自引擎；meta.asOf 保留构建时的截止日
 *   3. 重算结果写回缓存
 *   4. 引擎抛错时退回原数据，不白屏
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOT = fs.readFileSync(path.join(ROOT, "web/assets/boot.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  \u2713 " + name);
  else { fail++; console.log("  \u2717 " + name); }
}

function makeEnv(opts) {
  const store = new Map();
  const engineCalls = [];
  const tables = { "人员综合信息": [["姓名", "岗位"], ["甲", "机长"]] };
  const ctx = {
    console,
    URLSearchParams,
    Date,
    JSON,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    location: { protocol: "file:", search: "", reload: () => {}, replace: () => {}, href: "" },
    document: {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
      body: { appendChild: () => {} },
      createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, addEventListener() {} }),
      getElementById: () => null,
    },
  };
  ctx.globalThis = ctx;
  ctx.DATA = {
    people: [{ name: "旧快照" }],
    meta: { today: "2026-12-01", asOf: "2026-12-01", source: "data/build/data.js" },
    tables: tables,
    raw: { "人员综合信息": { cols: ["姓名"], rows: [["甲"]] } },
  };
  ctx.SZIngest = { run: () => { throw new Error("rebase 不应调用 SZIngest.run"); } };
  if (!opts || !opts.noRaw) ctx.SZRaw = { pick: () => ({ "人员综合信息": [["姓名"], ["甲"]] }) };
  ctx.SZEngine = {
    computeEngine: (t) => {
      engineCalls.push(t);
      if (opts && opts.throwEngine) throw new Error("engine broke");
      return { people: [{ name: "甲" }], meta: { today: "2026-12-06" } };
    },
  };
  vm.createContext(ctx);
  vm.runInContext(BOOT, ctx, { filename: "boot.js" });
  return { ctx, store, engineCalls, tables };
}

/* 1. 正常重算 */
{
  const env = makeEnv({});
  await new Promise((r) => setTimeout(r, 20));
  const d = env.ctx.DATA;
  ok(env.engineCalls.length === 1, "重算：engine 被调用一次");
  ok(env.engineCalls[0] === env.tables, "重算：engine 收到 data.tables（对象）");
  ok(d.people.length === 1 && d.people[0].name === "甲", "重算：people 来自引擎");
  ok(d.meta.today === "2026-12-06", "重算：today 是引擎的今天");
  ok(d.meta.asOf === "2026-12-01", "重算：asOf 保留构建截止日");
  ok(d.meta.source === "data/build/data.js", "重算：source 保留");
  ok(d.tables === env.tables, "重算：tables 原样留给下次");
  ok(d.raw && d.raw["人员综合信息"], "重算：raw 仍在（供审班/重点人员使用）");
  const cached = JSON.parse(env.store.get("szw5_data_v1") || "{}");
  ok(cached.people && cached.people[0].name === "甲", "重算：结果写回缓存");
  ok(cached.meta && cached.meta.asOf === "2026-12-01", "重算：缓存里 asOf 也在");
}

/* 2. 引擎抛错 → 退回原数据 */
{
  const env = makeEnv({ throwEngine: true });
  await new Promise((r) => setTimeout(r, 20));
  ok(env.ctx.DATA.people[0].name === "旧快照", "兜底：引擎抛错时保留原数据");
  ok(env.ctx.DATA.meta.today === "2026-12-01", "兜底：不伪造 today");
}

/* 3. raw.js 还没加载（旧 index 顺序）时，data.js 里的 raw 不能被重算丢掉 */
{
  const env = makeEnv({ noRaw: true });
  await new Promise((r) => setTimeout(r, 20));
  ok(env.ctx.DATA.raw && env.ctx.DATA.raw["人员综合信息"], "兜底：SZRaw 未加载时保留 data.raw");
}

console.log(fail === 0 ? "RESULT: PASS" : "RESULT: FAIL " + fail + " 项");
process.exit(fail === 0 ? 0 : 1);
