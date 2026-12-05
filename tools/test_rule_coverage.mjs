/* P12 规则覆盖审计：生命周期要求必须全部有规则或显式手工标记，禁止“沉默的缺口”。 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../web/assets/cycle.js");
const R = require("../web/assets/rules.js");

let bad = 0;
const rows = C.REQS.map((r) => {
  const rid = C.ruleOf(r);
  const rule = rid ? R.RULES_BY_ID[rid] : null;
  let status = "rule";
  if (!rid) status = r.manual ? "manual" : "gap";
  else if (!rule) status = "missing";
  return { r, rid, rule, status };
});

const cnt = { rule: 0, manual: 0, missing: 0, gap: 0 };
rows.forEach((x) => cnt[x.status]++);

const ids = R.RULES.map((r) => r.id);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
if (dup.length) { console.error("重复规则 ID:", [...new Set(dup)]); bad++; }
if (R.RULE_COUNT < 50) { console.error("规则数不足 50:", R.RULE_COUNT); bad++; }

rows.forEach((x) => {
  if (x.status === "missing") { console.error("规则不存在:", x.r.label, "→", x.rid); bad++; }
  if (x.status === "gap") { console.error("缺规则/缺手工标记:", x.r.stage, x.r.cat, x.r.label); bad++; }
});

console.log("要求总数", C.REQS.length, "规则数", R.RULE_COUNT);
console.log("状态", cnt);
console.log(bad ? "RESULT FAIL" : "RESULT PASS");
process.exit(bad ? 1 : 0);
