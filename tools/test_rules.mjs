/* 规则层自测：node _work/test_rules.mjs
   校验：规则数量/唯一性/字段完整/条款存在/判定不炸/输出可解释。 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/* 规则实跑的数据源：SZ_FIXTURE（干净检出/CI 用合成样本，不碰真实人员数据）优先，
   否则用本机 data/work/dump.json；两者都没有才 SKIP。 */
const FIX = process.env.SZ_FIXTURE || "";
const DUMP = join(ROOT, "data/work/dump.json");
let eng, source;
if (FIX) {
  const fx = /^[A-Za-z]:[\\/]|^\//.test(FIX) ? FIX : join(ROOT, FIX);
  if (!fs.existsSync(fx)) { console.log("RESULT: FAIL 1 项\n  - SZ_FIXTURE 指向的文件不存在：" + fx); process.exit(1); }
  const fixture = JSON.parse(fs.readFileSync(fx, "utf8"));
  const { computeEngine } = require(join(ROOT, "web/assets/engine.js"));
  eng = computeEngine(fixture.tables || {});
  source = "合成样本 " + fx.split(/[\\/]/).pop();
} else {
  if (!fs.existsSync(DUMP)) {
    // 仓库里不放人员数据（data/** 被忽略），干净检出或 CI 上没有 dump 是正常的
    console.log("  · 没有 data/work/dump.json（干净检出/CI），规则实跑跳过；本机先跑 tools\\更新台账.ps1 生成。");
    console.log("RESULT: SKIP");
    process.exit(0);
  }
  const { computeEngine } = require(join(ROOT, "web/assets/engine.js"));
  eng = computeEngine(JSON.parse(fs.readFileSync(DUMP, "utf8")).data);
  source = "data/work/dump.json";
}
const SZRules = require(join(ROOT, "web/assets/rules.js"));
// 外部依据白名单（与页面抽屉同源：clause-util.js 的 EXTERNAL）
const CU = require(join(ROOT, "web/assets/clause-util.js"));
const kb = JSON.parse(fs.readFileSync(join(ROOT, "docs/kb/clauses.json"), "utf8"));
const clauseIds = new Set();
kb.sections.forEach((s) => (s.clauses || []).forEach((c) => clauseIds.add(String(c.id))));

const fail = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); };
console.log("数据源        " + source);

/* 1. 结构 */
ok(SZRules.RULE_COUNT >= 40, `规则数 ${SZRules.RULE_COUNT} < 40`);
const ids = SZRules.RULES.map((r) => r.id);
ok(new Set(ids).size === ids.length, "规则 id 有重复");
const KINDS = new Set(["training", "qual", "check", "risk", "quality", "exp"]);
SZRules.RULES.forEach((r) => {
  ok(!!r.id && !!r.clause && !!r.topic, `规则 ${r.id} 缺字段`);
  ok(KINDS.has(r.kind), `规则 ${r.id} kind=${r.kind} 非法`);
  ok(typeof r.check === "function", `规则 ${r.id} 没有 check()`);
  ok(!!r.action, `规则 ${r.id} 没有 action`);
  /* 条款必须在手册原文里，或显式登记为外部依据（不伪造原文，抽屉显示来源） */
  ok(clauseIds.has(r.clause) || !!CU.EXTERNAL[r.clause], `规则 ${r.id} 条款 ${r.clause} 既不在 clauses.json 也没登记为外部依据`);
});

/* 2. 判定 */
const alerts = SZRules.evaluate(eng);
const key = new Set();
alerts.forEach((a) => {
  const k = a.pid + "|" + a.ruleId;
  ok(!key.has(k), `重复预警 ${k}`);
  key.add(k);
  ok(["red", "amber", "yellow", "gray"].includes(a.level), `预警级别非法 ${a.level}`);
  ok(!!a.evidence, `预警 ${a.ruleId} 没有证据`);
  ok(!!a.clause, `预警 ${a.ruleId} 没有条款`);
  ok(!!a.action, `预警 ${a.ruleId} 没有动作`);
});

const sum = SZRules.summarize(alerts);
const fired = new Set(alerts.map((a) => a.ruleId));
const silent = SZRules.RULES.filter((r) => !fired.has(r.id)).map((r) => r.id);
const perRule = {};
alerts.forEach((a) => (perRule[a.ruleId] = (perRule[a.ruleId] || 0) + 1));

console.log("规则数        " + SZRules.RULE_COUNT);
const clauseOk = SZRules.RULES.filter((r) => clauseIds.has(r.clause) || !!CU.EXTERNAL[r.clause]).length;
const extCount = SZRules.RULES.filter((r) => !clauseIds.has(r.clause) && !!CU.EXTERNAL[r.clause]).length;
console.log("条款依据可查  " + clauseOk + "/" + SZRules.RULES.length + "（手册原文 " + (clauseOk - extCount) + " / 外部依据 " + extCount + "）");
console.log("人 / 预警     " + eng.people.length + " / " + alerts.length);
console.log("预警（红橙黄） " + sum.hot + " 条，涉及 " + sum.people + " 人");
console.log("数据缺口（灰） " + sum.quality + " 条，涉及 " + sum.qualityPeople + " 人");
console.log("按级别        " + JSON.stringify(sum.byLevel));
console.log("按类目        " + JSON.stringify(sum.byKind));
console.log("触发规则      " + fired.size + " 条");
console.log("每规则条数    " + Object.entries(perRule).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ":" + v).join(" "));
console.log("沉默规则      " + silent.length + " 条：" + silent.join(","));
console.log("人均预警      " + (sum.hot / eng.people.length).toFixed(2));

if (fail.length) {
  console.log("\nRESULT: FAIL " + fail.length + " 项");
  fail.slice(0, 20).forEach((m) => console.log("  - " + m));
  process.exit(1);
}
console.log("\nRESULT: PASS");
