/* ego 脚本登记门禁：tools/ego-*.mjs 与 tools/ego-registry.md 必须一一对应。
   防止再出现「17 个脚本没人说得清验什么」的情况。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = fs.readdirSync(path.join(ROOT, "tools")).filter((f) => /^ego-.*\.mjs$/.test(f)).sort();
const reg = fs.readFileSync(path.join(ROOT, "tools/ego-registry.md"), "utf8");

const checks = [];
checks.push(["登记表存在", reg.includes("# tools/ego-*.mjs 验收脚本登记")]);
checks.push(["至少 10 个 ego 脚本", files.length >= 10]);
const missing = files.filter((f) => !reg.includes("`" + f + "`"));
checks.push(["每个脚本都在登记表里（缺 " + missing.join(",") + "）", missing.length === 0]);
const listed = (reg.match(/`ego-[^`]+\.mjs`/g) || []).map((s) => s.slice(1, -1));
const ghost = [...new Set(listed)].filter((f) => !files.includes(f));
checks.push(["登记表没有不存在的脚本（多 " + ghost.join(",") + "）", ghost.length === 0]);
const noHeader = files.filter((f) => !fs.readFileSync(path.join(ROOT, "tools", f), "utf8").startsWith("//"));
checks.push(["每个脚本第一行都写了验什么（缺 " + noHeader.join(",") + "）", noHeader.length === 0]);

let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log((ok ? "✓" : "✗") + " " + name);
}
console.log(bad ? "RESULT: FAIL " + bad + " 项" : "RESULT: PASS");
process.exit(bad ? 1 : 0);
