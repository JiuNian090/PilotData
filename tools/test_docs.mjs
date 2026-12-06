/* 文档数字门禁：架构文档里「可执行规则 N 条」必须等于 rules.js 的实际条数。
   防止再出现「文档写 40、运行时 50」这种新读者按文档验收就误判的漂移。 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const RULES = require(path.join(ROOT, "web/assets/rules.js")).RULES;
const docPath = path.join(ROOT, "docs/架构-v2-确认.md");
const doc = fs.readFileSync(docPath, "utf8");

const checks = [];
const m = /`web\/assets\/rules\.js`：\*\*(\d+) 条\*\*/.exec(doc);
checks.push(["架构文档有「rules.js：N 条」的表述", !!m]);
const docCount = m ? Number(m[1]) : -1;
checks.push(["文档条数与 rules.js 一致（" + docCount + " vs " + RULES.length + "）", docCount === RULES.length]);
checks.push(["架构文档不再出现「现状约 40 条」", !doc.includes("现状约 40 条")]);
const p3 = fs.readFileSync(path.join(ROOT, "docs/P3-规则层-实现说明.md"), "utf8");
checks.push(["P3 实现说明的条数与 rules.js 一致", p3.includes("可执行规则 " + RULES.length + " 条")]);

let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log((ok ? "✓" : "✗") + " " + name);
}
console.log(bad ? "RESULT: FAIL " + bad + " 项" : "RESULT: PASS");
process.exit(bad ? 1 : 0);
