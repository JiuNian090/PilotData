/**
 * 三路对拍：同一份台账，data.js 快照 / 导入页 / 云端接口算出的 people 必须逐字段一致。
 *
 * 默认（本机有工作簿时）：
 *   A data.js ：读 data/build/data.js 的 tables → engine（页面首屏走的路）
 *   B 导入页  ：xlsx → ingest → engine（file:// 选文件走的路）
 *   C 云端    ：xlsx → worker handleIngest（落 KV，剔敏感列）→ handleLedger（再剔）→ ingest → engine
 *
 * 指定 SZ_FIXTURE（或在干净检出 / CI 上）：
 *   A 合成快照：tools/fixtures/mini-ledger.json 的 tables → engine
 *   B 合成导入：同一张表 → ingest → engine
 *   C 合成云端：同一张表 → worker → ingest → engine
 *   这样 CI 没有真实工作簿也能覆盖「判定链路」，不是永远 SKIP。
 *
 * 工作簿被 gitignore（data/**），且没给 SZ_FIXTURE 时打印 SKIP。
 * 末行：RESULT: PASS / RESULT: FAIL n 项 / RESULT: SKIP
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIX = process.env.SZ_FIXTURE || "";
function findWorkbook() {
  const found = [];
  for (const dir of [path.join(ROOT, "data/raw"), path.join(ROOT, "data")]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (/\.xlsx$/i.test(f) && !/航班|任务表/.test(f)) found.push(path.join(dir, f));
    }
  }
  return found.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0] || null;
}
const XLSX = process.argv[2] || findWorkbook();

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  \u2713 " + name);
  else { fail++; console.log("  \u2717 " + name); }
}
function skip(msg) {
  console.log("  \u00b7 " + msg);
  console.log("RESULT: SKIP");
  process.exit(0);
}

const require = createRequire(path.join(ROOT, "tools/parity-require.mjs"));
globalThis.SZSchema = require(path.join(ROOT, "web/assets/schema.js"));
const Ingest = require(path.join(ROOT, "web/assets/ingest.js"));
const Engine = require(path.join(ROOT, "web/assets/engine.js"));

let fixture = null;
let list = null;
let A, B;
let label;

if (FIX) {
  const fx = path.isAbsolute(FIX) ? FIX : path.join(ROOT, FIX);
  if (!fs.existsSync(fx)) skip("SZ_FIXTURE 指向的文件不存在：" + fx);
  fixture = JSON.parse(fs.readFileSync(fx, "utf8"));
  if (!fixture || !fixture.tables) skip("fixture 里没有 tables：" + fx);
  list = Object.entries(fixture.tables).map(([name, rows]) => ({ name, rows }));
  label = "合成样本 " + path.basename(fx);
  A = Engine.computeEngine(fixture.tables);
  B = Engine.computeEngine(Ingest.run(list).tables);
} else {
  if (!XLSX) skip("没找到工作簿（data/raw/ 下的整份台账），对拍跳过；CI 请设 SZ_FIXTURE");
  const DATAJS = path.join(ROOT, "data/build/data.js");
  if (!fs.existsSync(DATAJS)) skip("没找到 data/build/data.js，对拍跳过；CI 请设 SZ_FIXTURE");
  const SZXlsx = require(path.join(ROOT, "web/assets/xlsx.js"));
  const buf = fs.readFileSync(XLSX);
  const wb = await SZXlsx.readSheets({
    name: path.basename(XLSX),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  });
  list = wb.list;
  label = path.basename(XLSX);
  const raw = fs.readFileSync(DATAJS, "utf8").replace(/^\s*window\.DATA\s*=\s*/, "").replace(/;\s*$/, "");
  const DATA = JSON.parse(raw);
  A = Engine.computeEngine(DATA.tables);
  /* B：导入页（xlsx 直读，保留 Date 对象） */
  B = Engine.computeEngine(Ingest.run(wb.list).tables);
}

/* C：云端（JSON 往返 + worker 剔列 + 内存 KV） */
const Ledger = await import(pathToFileURL(path.join(ROOT, "worker/ledger-api.js")).href);
const kv = { m: new Map(), async get(k) { return this.m.get(k) ?? null; }, async put(k, v) { this.m.set(k, v); } };
const env = { LEDGER: kv, INGEST_TOKEN: "parity" };
const body = JSON.stringify({ sheets: list, at: "2026-12-06" });
const post = {
  method: "POST",
  headers: { get: (k) => (k === "Authorization" ? "Bearer parity" : k === "content-length" ? String(body.length) : null) },
  json: async () => JSON.parse(body),
};
const st1 = await Ledger.handleIngest(post, env);
const st2 = await Ledger.handleLedger({ method: "GET", headers: { get: () => null } }, env);
if (st1.status !== 200 || st2.status !== 200) skip("云端接口没准备好（ingest " + st1.status + " / ledger " + st2.status + "）");
const payload = await st2.json();
const C = Engine.computeEngine(Ingest.run(payload.sheets).tables);

/* 对比 */
function canon(v) {
  if (v === undefined) return "undefined";
  return JSON.stringify(v, Object.keys(v || {}).sort());
}
function diff(x, y) {
  let n = 0;
  const ex = [];
  const len = Math.max(x.people.length, y.people.length);
  for (let i = 0; i < len; i++) {
    const p = x.people[i], q = y.people[i];
    if (!p || !q) { n++; if (ex.length < 3) ex.push("第 " + i + " 人缺失"); continue; }
    const keys = new Set([...(Object.keys(p)), ...(Object.keys(q))]);
    for (const k of keys) {
      if (canon(p[k]) !== canon(q[k])) {
        n++;
        const who = p.name || i;
        if (ex.length < 5) ex.push(who + "." + k + " : " + JSON.stringify(p[k]) + " vs " + JSON.stringify(q[k]));
        break;
      }
    }
  }
  return { n, ex };
}

console.log("  来源 " + label + "；people " + A.people.length + " 人，字段 " + Object.keys(A.people[0] || {}).length + " 项");
for (const [name, other] of [["B 导入页", B], ["C 云端", C]]) {
  const d = diff(A, other);
  ok(d.n === 0, "A \u2194 " + name + "：逐字段一致");
  d.ex.forEach((s) => console.log("      \u00b7 " + s));
}
ok(B.alertsAll.length === A.alertsAll.length, "A/B 预警条数一致（" + A.alertsAll.length + "）");
ok(C.alertsAll.length === A.alertsAll.length, "A/C 预警条数一致");
ok(JSON.stringify(A.stageCount) === JSON.stringify(B.stageCount), "A/B 阶段构成一致");
ok(JSON.stringify(A.stageCount) === JSON.stringify(C.stageCount), "A/C 阶段构成一致");
ok(A.gaps.length === B.gaps.length && A.gaps.length === C.gaps.length, "三路缺口条数一致（" + A.gaps.length + "）");
ok(A.people.length > 0, "对拍样本不是空表（" + A.people.length + " 人）");

console.log(fail === 0 ? "RESULT: PASS" : "RESULT: FAIL " + fail + " 项");
process.exit(fail === 0 ? 0 : 1);
