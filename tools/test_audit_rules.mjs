/**
 * 审班规则条款单一来源回归（阶段2 架构第 1 条）。
 *
 * 背景：audit-data.js 原来每个 add()/reasons.push() 各带一个手写条款号，
 * 与 audit-kb.js（由 docs/kb/audit/*.json 生成的唯一知识库）分叉：
 *   A08 写 3.1.2 而 KB 是 2.4.1.1；A02 写 4.2.5 而 KB 是 4.2；A17 写 6 而 KB 是 2.3.1。
 * 页面因此出现「规则 A08 · 条款 3.1.2」，点「查看原文」却跳到 2.4.1.1。
 *
 * 这条门禁保证：
 *   1. clauseOf() 从 KB 取条款号，未收录的规则返回空串（不编造）；
 *   2. 规则 id 都能在 KB 里找到；
 *   3. 源码里不再出现手写条款号（add/reasons 的 clause 一律走 clauseOf）；
 *   4. 真实跑一遍 evaluate()/evaluatePair()，产出的条款号与 KB 一致。
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KB_SRC = fs.readFileSync(path.join(ROOT, "web/assets/audit-kb.js"), "utf8");
const DATA_SRC = fs.readFileSync(path.join(ROOT, "web/assets/audit-data.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

/* ---------- 1. 载入 KB 与 audit-data ---------- */
{
  const ctx = { console, Date, JSON, Math };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(KB_SRC, ctx, { filename: "audit-kb.js" });
  ok(ctx.SZAUDIT_KB && Array.isArray(ctx.SZAUDIT_KB.rules), "audit-kb.js 载入后提供 SZAUDIT_KB.rules");
  const KB = ctx.SZAUDIT_KB;
  vm.runInContext(DATA_SRC, ctx, { filename: "audit-data.js" });
  const D = ctx.SZAuditData;
  ok(D && typeof D.evaluate === "function" && typeof D.clauseOf === "function", "audit-data.js 导出 evaluate/clauseOf");

  const kbClause = {};
  KB.rules.forEach((r) => { kbClause[r.id] = r.clause; });

  /* ---------- 2. clauseOf 取 KB ---------- */
  ok(D.clauseOf("A08") === "2.4.1.1", "A08 取 KB 的 2.4.1.1（不再手写 3.1.2）");
  ok(D.clauseOf("A02") === String(kbClause.A02), "A02 取 KB 的 " + kbClause.A02 + "（不再手写 4.2.5）");
  ok(D.clauseOf("A17") === "2.3.1", "A17 取 KB 的 2.3.1（不再手写 6）");
  ok(D.clauseOf("A99") === "", "KB 里没有的规则返回空串而不是编一个条款");

  /* ---------- 3. 源码静态检查 ---------- */
  const literal = DATA_SRC.match(/clause:\s*"\d/g) || [];
  ok(literal.length === 0, "audit-data.js 里不再有手写条款号（clause: \"数字\" 共 " + literal.length + " 处）");

  const usedIds = new Set();
  const re = /(?:add\([^;]*?"(A\d{2})"|clauseOf\("(A\d{2})"\))/g;
  let m;
  while ((m = re.exec(DATA_SRC))) usedIds.add(m[1] || m[2]);
  ok(usedIds.size >= 12, "源码中识别到 " + usedIds.size + " 个规则 id：" + [...usedIds].sort().join(" "));
  const missing = [...usedIds].filter((id) => !kbClause[id]);
  ok(missing.length === 0, "所有规则 id 都能在 KB 里找到" + (missing.length ? "（缺 " + missing.join("、") + "）" : ""));

  /* ---------- 4. 真实跑规则 ---------- */
  const flights = [{
    backup: false, segs: 2, intl: false, special: [], dep: "09:00", arr: "11:00", watchAps: [],
    crew: [
      { name: "老机长", rank: "CAPA", id: "P1", is55: true },
      { name: "新副驾", rank: "FOB", id: "P2" },
    ],
  }];
  D.evaluate(flights);
  const a08 = (flights[0].risks || []).filter((r) => r.rule === "A08");
  ok(a08.length >= 1, "evaluate() 对 55 岁机长 + 非 B 类副驾产出 A08");
  ok(a08.every((r) => Array.isArray(r.who) && r.who.indexOf("老机长") >= 0), "A08 风险对象带出涉及人员（who 含机长）");
  const info01 = D.ruleInfo("A01");
  ok(!!(info01 && info01.quote && info01.action && info01.category === "组"), "ruleInfo() 能从 KB 取到分类、原文与「怎么做」");
  ok(a08.every((r) => r.clause === "2.4.1.1"), "evaluate() 产出的 A08 条款号是 2.4.1.1");
  const other = (flights[0].risks || []).filter((r) => r.rule !== "A08");
  ok(other.every((r) => r.clause === (kbClause[r.rule] || "")), "evaluate() 其余规则条款号均与 KB 一致");

  const pair = D.evaluatePair(
    { name: "老机长", rank: "CAPA", id: "P1", is55: true },
    { name: "新副驾", rank: "FOB", id: "P2" }
  );
  const badReason = (pair.reasons || []).filter((r) => r.clause);
  ok(badReason.length >= 1, "evaluatePair() 产出带条款的原因");
  ok(badReason.every((r) => r.clause === "2.4.1.1"), "evaluatePair() 的条款号也是 2.4.1.1（不再出现 3.1.2）");

  const two55 = D.evaluateCrew([
    { name: "老机长", rank: "CAPA", id: "P1", is55: true },
    { name: "新副驾", rank: "FOB", id: "P2" },
  ]);
  ok(two55.level === "red" && two55.threeStatus === "missing", "evaluateCrew()：55 岁机长 + 两名机组判为需三人制");

  const three55 = D.evaluateCrew([
    { name: "老机长", rank: "CAPA", id: "P1", is55: true },
    { name: "新副驾", rank: "FOB", id: "P2" },
    { name: "第三位", rank: "FOC", id: "P3" },
  ]);
  ok(three55.level === "ok" && three55.threeStatus === "met", "evaluateCrew()：补第三位且一副 B 类以上 → 满足");
  ok(three55.reasons.some((r) => /达 B 类以上/.test(r.text)), "evaluateCrew()：满足时说明一副等级达 B 类以上");

  const three55Low = D.evaluateCrew([
    { name: "老机长", rank: "CAPA", id: "P1", is55: true },
    { name: "低等级副驾", rank: "FOA1", id: "P2" },
    { name: "低等级第三位", rank: "FOA2", id: "P3" },
  ]);
  ok(three55Low.level === "red" && three55Low.threeStatus === "met", "evaluateCrew()：三人制但一副低于 B 类 → 红线（副驾不合规）");

  const threeC = D.evaluateCrew([
    { name: "C 类机长", rank: "CAPC", id: "C1" },
    { name: "B 类副驾", rank: "FOB", id: "C2" },
    { name: "第三位", rank: "FOC", id: "C3" },
  ]);
  ok(threeC.level === "ok" && threeC.threeStatus === "met", "evaluateCrew()：C 类机长 + B 类副驾补第三位后满足");

  const zkThree = D.evaluateCrew([
    { name: "机长", rank: "CAPA", id: "Z1" },
    { name: "副驾", rank: "FOB", id: "Z2" },
    { name: "关注人员", rank: "FOC", id: "Z3", zk: { cat: "作风类", level: "高度关注" } },
  ]);
  ok(zkThree.threeStatus === "met" && zkThree.reasons.some((r) => /三人制已满足/.test(r.text)), "evaluateCrew()：关注人员需三人制时标记已满足");
}

console.log(fail ? "\nRESULT: FAIL " + fail + " 项" : "\nRESULT: PASS");
process.exit(fail ? 1 : 0);
