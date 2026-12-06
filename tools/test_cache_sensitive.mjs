/**
 * 本机缓存脱敏回归（审计 F014）：
 *   localStorage 里的 szw5_data_v1 不能带身份证号 / 手机号 / 住址等身份列，
 *   剔列口径必须和 worker/ledger-api.js 一致，而且引擎对剔列后的 tables 仍算出同样的人。
 *
 * 覆盖：
 *   1. boot.js 与 worker/ledger-api.js 的 SENSITIVE_COL 正则源码相同（改一边必须改另一边）
 *   2. stripSensitive：表头命中整列删、每行同步过滤、列序不变、计数正确
 *   3. cachePayload：缓存体被替换、原 DATA 不被改动、meta.cacheRedacted 记录剔了几列
 *   4. writeCache 走 boot 时写进 localStorage 的 JSON 不含敏感列
 *   5. 引擎等价：剔列前后 people / alerts / gaps 一致，逐人字段无差异
 *
 * 末行：RESULT: PASS / RESULT: FAIL n 项
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOT = fs.readFileSync(path.join(ROOT, "web/assets/boot.js"), "utf8");
const LEDGER = fs.readFileSync(path.join(ROOT, "worker/ledger-api.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  \u2713 " + name);
  else { fail++; console.log("  \u2717 " + name); }
}

function makeEnv() {
  const store = new Map();
  const ctx = {
    console,
    URLSearchParams,
    Date,
    JSON,
    setTimeout, clearTimeout,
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
      querySelector: () => null,
    },
  };
  ctx.globalThis = ctx;
  ctx.SZBoot = null;
  vm.createContext(ctx);
  vm.runInContext(BOOT, ctx, { filename: "boot.js" });
  return { ctx, store };
}

/* 1. 两边正则一致 */
const reOf = (src) => {
  const m = src.match(/SENSITIVE_COL\s*=\s*\/(.+?)\/[imsu]*\s*;/);
  return m ? m[1] : null;
};
ok(reOf(BOOT) !== null && reOf(BOOT) === reOf(LEDGER), "boot.js 与 worker/ledger-api.js 的 SENSITIVE_COL 正则相同");

/* 2-3. 剔列与缓存体 */
const { ctx, store } = makeEnv();
const SZ = ctx.SZBoot;
ok(!!SZ && typeof SZ.stripSensitive === "function", "boot 暴露 stripSensitive / cachePayload");
const tables = {
  人员综合信息: [
    ["姓名", "身份证号", "手机号", "岗位", "护照有效期"],
    ["甲", "440101199001011234", "13800138000", "机长", "2027-03-01"],
    ["乙", "440101199202022345", "13900139000", "副驾驶", "2026-09-01"],
  ],
  其他: [["备注"], ["只有一行"]],
};
const stripped = SZ.stripSensitive(tables);
ok(JSON.stringify(stripped.tables.人员综合信息[0]) === JSON.stringify(["姓名", "岗位", "护照有效期"]), "表头：敏感列整列删除、其余列序不变");
ok(JSON.stringify(stripped.tables.人员综合信息[1]) === JSON.stringify(["甲", "机长", "2027-03-01"]), "数据行：值随表头同步剔除");
ok(stripped.removed === 2, "removed 计数 = 2（身份证号、手机号）");
ok(JSON.stringify(stripped.tables.其他) === JSON.stringify(tables.其他), "没有命中列的表原样保留");

const DATA = { people: [{ name: "甲" }], meta: { today: "2026-12-06" }, tables: tables, raw: tables };
const payload = SZ.cachePayload(DATA);
ok(payload.tables !== DATA.tables && payload.raw !== DATA.raw, "cachePayload 返回新的 tables / raw（不就地改 DATA）");
ok(JSON.stringify(DATA.tables.人员综合信息[0]).includes("身份证号"), "原 DATA 仍保留原表（内存里照常用）");
ok(payload.meta.cacheRedacted === 4, "meta.cacheRedacted = tables 2 + raw 2 = 4");
ok(!JSON.stringify(payload).includes("440101199001011234") && !JSON.stringify(payload).includes("13800138000"), "缓存体（含 raw）不含身份证号/手机号值");

/* 4. writeCache 走 boot：DATA 入口写缓存时不落敏感列 */
{
  const env2 = makeEnv();
  env2.ctx.DATA = { people: [{ name: "甲" }], meta: { today: "2026-12-06" }, tables: tables };
  env2.ctx.SZEngine = { computeEngine: () => ({ people: [{ name: "甲" }], meta: { today: "2026-12-06" }, alertsAll: [], gaps: {} }) };
  env2.ctx.SZIngest = { run: () => { throw new Error("不应走 SZIngest"); } };
  env2.ctx.SZRaw = { pick: (t) => t };
  vm.runInContext(BOOT, env2.ctx, { filename: "boot.js" }); // 重复加载：DATA 入口会执行
  const cached = env2.store.get("szw5_data_v1");
  ok(typeof cached === "string" && !cached.includes("身份证号") && !cached.includes("13800138000"), "writeCache 写入的 localStorage 不含敏感列（tables 与 raw 都剔）");
  ok(!!cached && JSON.parse(cached).meta.cacheRedacted === 4, "写入缓存的 meta.cacheRedacted = 4（tables 2 + raw 2）");
}

/* 5. 引擎等价（有工作簿快照时） */
const DATAJS = path.join(ROOT, "data/build/data.js");
if (!fs.existsSync(DATAJS)) {
  console.log("  \u00b7 没有 data/build/data.js，引擎等价跳过");
} else {
  const require = createRequire(path.join(ROOT, "tools/parity-require.mjs"));
  globalThis.SZSchema = require(path.join(ROOT, "web/assets/schema.js"));
  const Engine = require(path.join(ROOT, "web/assets/engine.js"));
  const raw = fs.readFileSync(DATAJS, "utf8").replace(/^\s*window\.DATA\s*=\s*/, "").replace(/;\s*$/, "");
  const full = JSON.parse(raw);
  const cut = SZ.stripSensitive(full.tables);
  const A = Engine.computeEngine(full.tables);
  const B = Engine.computeEngine(cut.tables);
  ok(A.people.length === B.people.length, "剔列前后 people 人数一致（" + A.people.length + "）");
  ok((A.alertsAll || []).length === (B.alertsAll || []).length, "剔列前后预警条数一致（" + (A.alertsAll || []).length + "）");
  ok(JSON.stringify(A.gaps) === JSON.stringify(B.gaps), "剔列前后缺口统计一致");
  const canon = (p) => JSON.stringify(p, Object.keys(p).sort());
  const diff = A.people.filter((p, i) => canon(p) !== canon(B.people[i])).length;
  ok(diff === 0, "剔列前后逐人字段无差异（0/" + A.people.length + "）");
  ok(cut.removed >= 6, "缓存脱敏至少剔掉 6 个身份/联系方式列（实际 " + cut.removed + "）");
}

console.log(fail ? "RESULT: FAIL " + fail + " \u9879" : "RESULT: PASS");
process.exit(fail ? 1 : 0);
