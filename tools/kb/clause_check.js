/* 条款回查：rules.js / rules-catalog.js 引用的条款号，是否真的在手册正文里。
   用法：node tools/kb/clause_check.js   （退出码 0=可执行规则全命中，1=有缺失）
   由 web/assets/clause-util.js 的 EXTERNAL 白名单声明的“外部依据”单独计数，不算缺失。 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const kb = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/kb/clauses.json"), "utf8"));
const rules = require(path.join(ROOT, "web/assets/rules.js"));
const catalog = require(path.join(ROOT, "web/assets/rules-catalog.js"));
const CU = require(path.join(ROOT, "web/assets/clause-util.js"));

const ids = new Set();
kb.sections.forEach((s) => (s.clauses || []).forEach((c) => ids.add(String(c.id))));

function head(clause) {
  // "4.1.1.1／4.2.1.1" → 取第一个；"3.4.4.8(6)" → 保留括号
  return String(clause).split(/[／/]/)[0].trim();
}
const miss = [];
let checked = 0;
let extCount = 0;

/* 1. 可执行规则：精确命中手册条款；白名单里的外部依据（CCAR/训练大纲/数据质量）单独计数 */
rules.RULES.forEach((r) => {
  checked++;
  if (ids.has(r.clause)) return;
  if (CU.EXTERNAL[r.clause]) {
    extCount++;
    return;
  }
  miss.push(["rule:" + r.id, r.clause]);
});

/* 2. 目录（说明页）：括号里是款下子项时，只要有父条款就算命中；
      训练表用 3.4.4(5) 记法，条款库是 3.4.4.5，两种都要认。 */
let catMiss = 0, sub = 0;
catalog.rows.forEach((row) => {
  const c = head(row[0]);
  if (!c) return;
  checked++;
  const cands = [c, c.split("(")[0].replace(/\.$/, "")];
  const m = /^([\d.]+)\((\d+)\)/.exec(c);
  if (m) cands.push(m[1].replace(/\.$/, "") + "." + m[2]);
  if (cands.some((x) => ids.has(x))) { if (!ids.has(c)) sub++; return; }
  catMiss++;
  if (catMiss <= 15) miss.push(["catalog", row[0]]);
});

console.log("条款库条款数   " + ids.size);
console.log("回查条目       " + checked);
console.log("可执行规则缺失 " + miss.filter((m) => m[0].startsWith("rule:")).length + "（外部依据 " + extCount + " 条由 clause-util 白名单声明）");
console.log("说明页子项引用 " + sub + "（父条款存在，正文里是款下 (1)a 之类）");
console.log("说明页缺失     " + catMiss);
if (miss.length) {
  console.log("\n缺失明细（最多 30 条）：");
  miss.slice(0, 30).forEach((m) => console.log("  " + m[0] + "  →  " + m[1]));
}
const hard = miss.filter((m) => m[0].startsWith("rule:")).length;
if (hard) process.exit(1);
console.log("\nPASS（可执行规则全部能在手册正文或 clause-util 外部依据里找到出处）");
